//! Optional GPU sensor readings through AMD's display driver library (ADL).
//!
//! AMD ships `atiadlxx.dll` with the Radeon driver in System32, so it can be
//! loaded dynamically with no extra software. Overdrive5 gives GPU activity,
//! engine clock, temperature and fan speed; Overdrive6 is used as a
//! temperature fallback. When the library or a value is not available every
//! field stays `None` and the rest of the app falls back to Windows counters.

#![cfg(windows)]

use std::ffi::c_void;

use windows_sys::Win32::Foundation::{FreeLibrary, HMODULE};
use windows_sys::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
use windows_sys::Win32::System::Memory::{GetProcessHeap, HeapAlloc};

type MallocCb = unsafe extern "system" fn(i32) -> *mut c_void;
type MainControlCreateFn = unsafe extern "system" fn(MallocCb, i32, *mut *mut c_void) -> i32;
type MainControlDestroyFn = unsafe extern "system" fn(*mut c_void) -> i32;
type NumAdaptersFn = unsafe extern "system" fn(*mut c_void, *mut i32) -> i32;
type ActiveGetFn = unsafe extern "system" fn(*mut c_void, i32, *mut i32) -> i32;
type ActivityFn = unsafe extern "system" fn(*mut c_void, i32, *mut AdlPmActivity) -> i32;
type Temp5Fn = unsafe extern "system" fn(*mut c_void, i32, i32, *mut i32) -> i32;
type Temp6Fn = unsafe extern "system" fn(*mut c_void, i32, *mut i32) -> i32;
type Fan5Fn = unsafe extern "system" fn(*mut c_void, i32, i32, *mut AdlFanSpeedValue) -> i32;

#[repr(C)]
#[derive(Default, Clone, Copy)]
struct AdlPmActivity {
    size: i32,
    engine_clock_10khz: i32,
    memory_clock_10khz: i32,
    vddc_mv: i32,
    activity_percent: i32,
    current_performance_level: i32,
    current_bus_speed: i32,
    current_bus_lanes: i32,
    max_bus_lanes: i32,
    reserved: i32,
}

#[repr(C)]
struct AdlFanSpeedValue {
    size: i32,
    speed_type: i32,
    fan_speed: i32,
    flags: i32,
}

#[derive(Debug, Clone, Default)]
pub struct AdlSample {
    pub utilization_percent: Option<f32>,
    pub clock_mhz: Option<u32>,
    pub temperature_c: Option<f32>,
    pub fan_percent: Option<f32>,
}

unsafe extern "system" fn adl_malloc(size: i32) -> *mut c_void {
    if size <= 0 {
        return std::ptr::null_mut();
    }
    let heap = GetProcessHeap();
    if heap.is_null() {
        return std::ptr::null_mut();
    }
    HeapAlloc(heap, 0, size as usize)
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

unsafe fn symbol<T: Copy>(lib: HMODULE, name: &[u8]) -> Option<T> {
    let p = GetProcAddress(lib, name.as_ptr())?;
    Some(std::mem::transmute_copy(&p))
}

struct Adl {
    lib: HMODULE,
    ctx: *mut c_void,
    adapters: Vec<i32>,
    destroy: MainControlDestroyFn,
    activity: ActivityFn,
    temp5: Temp5Fn,
    temp6: Option<Temp6Fn>,
    temp_n: Option<Temp5Fn>,
    fan5: Fan5Fn,
}

unsafe impl Send for Adl {}

impl Adl {
    fn load() -> Option<Self> {
        let mut lib: HMODULE = std::ptr::null_mut();
        for path in ["atiadlxx.dll", r"C:\Windows\System32\atiadlxx.dll"] {
            let w = wide(path);
            let h = unsafe { LoadLibraryW(w.as_ptr()) };
            if !h.is_null() {
                lib = h;
                break;
            }
        }
        if lib.is_null() {
            return None;
        }
        unsafe {
            let (Some(create), Some(destroy), Some(num_adapters), Some(active_get)) = (
                symbol::<MainControlCreateFn>(lib, b"ADL2_Main_Control_Create\0"),
                symbol::<MainControlDestroyFn>(lib, b"ADL2_Main_Control_Destroy\0"),
                symbol::<NumAdaptersFn>(lib, b"ADL2_Adapter_NumberOfAdapters_Get\0"),
                symbol::<ActiveGetFn>(lib, b"ADL2_Adapter_Active_Get\0"),
            ) else {
                FreeLibrary(lib);
                return None;
            };
            let (Some(activity), Some(temp5), Some(fan5)) = (
                symbol::<ActivityFn>(lib, b"ADL2_Overdrive5_CurrentActivity_Get\0"),
                symbol::<Temp5Fn>(lib, b"ADL2_Overdrive5_Temperature_Get\0"),
                symbol::<Fan5Fn>(lib, b"ADL2_Overdrive5_FanSpeed_Get\0"),
            ) else {
                FreeLibrary(lib);
                return None;
            };
            let temp6 = symbol::<Temp6Fn>(lib, b"ADL2_Overdrive6_Temperature_Get\0");
            let temp_n = symbol::<Temp5Fn>(lib, b"ADL2_OverdriveN_Temperature_Get\0");

            let mut ctx: *mut c_void = std::ptr::null_mut();
            // enumConnectedAdapters = 1
            if create(adl_malloc, 1, &mut ctx) != 0 || ctx.is_null() {
                FreeLibrary(lib);
                return None;
            }
            let mut count: i32 = 0;
            if num_adapters(ctx, &mut count) != 0 || count <= 0 {
                destroy(ctx);
                FreeLibrary(lib);
                return None;
            }
            let mut adapters = Vec::new();
            for i in 0..count.min(16) {
                let mut active: i32 = 0;
                if active_get(ctx, i, &mut active) == 0 && active != 0 {
                    adapters.push(i);
                }
            }
            if adapters.is_empty() {
                for i in 0..count.min(16) {
                    adapters.push(i);
                }
            }
            Some(Self {
                lib,
                ctx,
                adapters,
                destroy,
                activity,
                temp5,
                temp6,
                temp_n,
                fan5,
            })
        }
    }

    fn sample_adapter(&self, idx: i32) -> AdlSample {
        let mut out = AdlSample::default();
        unsafe {
            let mut act = AdlPmActivity {
                size: std::mem::size_of::<AdlPmActivity>() as i32,
                ..Default::default()
            };
            if (self.activity)(self.ctx, idx, &mut act) == 0 {
                if act.activity_percent >= 0 && act.activity_percent <= 100 {
                    out.utilization_percent = Some(act.activity_percent as f32);
                }
                if act.engine_clock_10khz > 0 {
                    out.clock_mhz = Some((act.engine_clock_10khz / 100) as u32);
                }
            }

            // OverdriveN temperature (works on Polaris and newer, 1/1000 C).
            let mut temp: i32 = 0;
            if let Some(temp_n) = self.temp_n {
                if temp_n(self.ctx, idx, 0, &mut temp) == 0 {
                    if let Some(t) = valid_temp(temp) {
                        out.temperature_c = Some(t);
                    }
                }
            }
            // Overdrive5 temperature fallback: thermal controller 0, 1/1000 C.
            if out.temperature_c.is_none() {
                let mut t5: i32 = 0;
                if (self.temp5)(self.ctx, idx, 0, &mut t5) == 0 {
                    if let Some(t) = valid_temp(t5) {
                        out.temperature_c = Some(t);
                    }
                }
            }
            if out.temperature_c.is_none() {
                if let Some(temp6) = self.temp6 {
                    let mut t6: i32 = 0;
                    if temp6(self.ctx, idx, &mut t6) == 0 {
                        if let Some(t) = valid_temp(t6) {
                            out.temperature_c = Some(t);
                        }
                    }
                }
            }

            let mut fan = AdlFanSpeedValue {
                size: std::mem::size_of::<AdlFanSpeedValue>() as i32,
                speed_type: 1, // ADL_DL_FANCTRL_SPEED_TYPE_PERCENT
                fan_speed: 0,
                flags: 0,
            };
            if (self.fan5)(self.ctx, idx, 0, &mut fan) == 0
                && fan.speed_type == 1
                && fan.fan_speed >= 0
                && fan.fan_speed <= 100
            {
                out.fan_percent = Some(fan.fan_speed as f32);
            }
        }
        out
    }

    fn sample(&self) -> Option<AdlSample> {
        for idx in &self.adapters {
            let s = self.sample_adapter(*idx);
            if s.utilization_percent.is_some()
                || s.temperature_c.is_some()
                || s.fan_percent.is_some()
                || s.clock_mhz.is_some()
            {
                return Some(s);
            }
        }
        None
    }
}

fn valid_temp(raw: i32) -> Option<f32> {
    if raw <= 0 {
        return None;
    }
    // Overdrive5 reports 1/1000 C (e.g. 45000); some drivers report whole C.
    let c = if raw > 1000 { raw as f32 / 1000.0 } else { raw as f32 };
    if (5.0..115.0).contains(&c) {
        Some(c)
    } else {
        None
    }
}

impl Drop for Adl {
    fn drop(&mut self) {
        unsafe {
            (self.destroy)(self.ctx);
            FreeLibrary(self.lib);
        }
    }
}

pub struct AmdSensors {
    adl: Option<Adl>,
}

impl AmdSensors {
    pub fn load() -> Self {
        Self { adl: Adl::load() }
    }

    pub fn sample(&self) -> Option<AdlSample> {
        self.adl.as_ref().and_then(|a| a.sample())
    }

    pub fn active(&self) -> bool {
        self.adl.is_some()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[ignore]
    fn live_adl_sample() {
        let s = AmdSensors::load();
        println!("adl active={}", s.active());
        if let Some(sample) = s.sample() {
            println!("{sample:?}");
        } else {
            println!("no adl sample");
        }
        assert!(s.active(), "ADL library should load on an AMD system");
    }
}
