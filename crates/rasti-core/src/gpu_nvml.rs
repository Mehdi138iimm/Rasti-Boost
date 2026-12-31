//! Optional GPU sensor readings through the NVIDIA Management Library.
//!
//! NVIDIA's display driver ships `nvml.dll` with the system, so loading it is
//! lightweight and needs no extra software. It gives GPU temperature, fan
//! speed, utilisation, VRAM and graphics clock in one call group. On machines
//! without an NVIDIA GPU (or without `nvml.dll`) every value is `None` and the
//! rest of the app falls back to Windows performance counters.

#![cfg(windows)]

use std::ffi::c_void;
use windows_sys::Win32::Foundation::{FreeLibrary, HMODULE};
use windows_sys::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};

type InitFn = unsafe extern "C" fn() -> i32;
type ShutdownFn = unsafe extern "C" fn() -> i32;
type GetCountFn = unsafe extern "C" fn(*mut u32) -> i32;
type GetHandleFn = unsafe extern "C" fn(u32, *mut *mut c_void) -> i32;
type GetNameFn = unsafe extern "C" fn(*mut c_void, *mut i8, u32) -> i32;
type GetTempFn = unsafe extern "C" fn(*mut c_void, u32, *mut u32) -> i32;
type GetFanFn = unsafe extern "C" fn(*mut c_void, *mut u32) -> i32;
type GetUtilFn = unsafe extern "C" fn(*mut c_void, *mut NvmlUtilization) -> i32;
type GetMemFn = unsafe extern "C" fn(*mut c_void, *mut NvmlMemory) -> i32;
type GetClockFn = unsafe extern "C" fn(*mut c_void, u32, *mut u32) -> i32;

#[repr(C)]
#[derive(Default)]
struct NvmlUtilization {
    gpu: u32,
    memory: u32,
}

#[repr(C)]
#[derive(Default)]
struct NvmlMemory {
    total: u64,
    free: u64,
    used: u64,
}

#[derive(Debug, Clone, Default)]
pub struct NvmlSample {
    pub name: String,
    pub utilization_percent: Option<f32>,
    pub memory_used_bytes: Option<u64>,
    pub memory_total_bytes: Option<u64>,
    pub temperature_c: Option<f32>,
    pub fan_percent: Option<f32>,
    pub clock_mhz: Option<u32>,
}

struct Nvml {
    lib: HMODULE,
    device: *mut c_void,
    name: String,
    shutdown: ShutdownFn,
    get_temp: GetTempFn,
    get_fan: GetFanFn,
    get_util: GetUtilFn,
    get_mem: GetMemFn,
    get_clock: GetClockFn,
}

unsafe impl Send for Nvml {}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

unsafe fn symbol<T: Copy>(lib: HMODULE, name: &[u8]) -> Option<T> {
    let p = GetProcAddress(lib, name.as_ptr())?;
    Some(std::mem::transmute_copy(&p))
}

impl Nvml {
    fn load() -> Option<Self> {
        let candidates = [
            "nvml.dll",
            r"C:\Windows\System32\nvml.dll",
            r"C:\Program Files\NVIDIA Corporation\NVSMI\nvml.dll",
        ];
        let mut lib: HMODULE = std::ptr::null_mut();
        for path in candidates {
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
            let Some(init) = symbol::<InitFn>(lib, b"nvmlInit_v2\0") else {
                FreeLibrary(lib);
                return None;
            };
            if init() != 0 {
                FreeLibrary(lib);
                return None;
            }
            let (Some(shutdown), Some(get_count), Some(get_handle), Some(get_name)) = (
                symbol::<ShutdownFn>(lib, b"nvmlShutdown\0"),
                symbol::<GetCountFn>(lib, b"nvmlDeviceGetCount_v2\0"),
                symbol::<GetHandleFn>(lib, b"nvmlDeviceGetHandleByIndex_v2\0"),
                symbol::<GetNameFn>(lib, b"nvmlDeviceGetName\0"),
            ) else {
                FreeLibrary(lib);
                return None;
            };
            let (Some(get_temp), Some(get_fan), Some(get_util), Some(get_mem), Some(get_clock)) = (
                symbol::<GetTempFn>(lib, b"nvmlDeviceGetTemperature\0"),
                symbol::<GetFanFn>(lib, b"nvmlDeviceGetFanSpeed\0"),
                symbol::<GetUtilFn>(lib, b"nvmlDeviceGetUtilizationRates\0"),
                symbol::<GetMemFn>(lib, b"nvmlDeviceGetMemoryInfo\0"),
                symbol::<GetClockFn>(lib, b"nvmlDeviceGetClockInfo\0"),
            ) else {
                shutdown();
                FreeLibrary(lib);
                return None;
            };

            let mut count: u32 = 0;
            if get_count(&mut count) != 0 || count == 0 {
                shutdown();
                FreeLibrary(lib);
                return None;
            }
            let mut device: *mut c_void = std::ptr::null_mut();
            if get_handle(0, &mut device) != 0 || device.is_null() {
                shutdown();
                FreeLibrary(lib);
                return None;
            }
            let mut name_buf = [0i8; 96];
            let name = if get_name(device, name_buf.as_mut_ptr(), name_buf.len() as u32) == 0 {
                let bytes: Vec<u8> = name_buf
                    .iter()
                    .take_while(|&&c| c != 0)
                    .map(|&c| c as u8)
                    .collect();
                String::from_utf8_lossy(&bytes).trim().to_string()
            } else {
                String::new()
            };

            Some(Self {
                lib,
                device,
                name,
                shutdown,
                get_temp,
                get_fan,
                get_util,
                get_mem,
                get_clock,
            })
        }
    }

    fn sample(&self) -> NvmlSample {
        let mut out = NvmlSample {
            name: self.name.clone(),
            ..Default::default()
        };
        unsafe {
            // NVML_TEMPERATURE_GPU = 0
            let mut temp: u32 = 0;
            if (self.get_temp)(self.device, 0, &mut temp) == 0 && temp > 0 && temp < 120 {
                out.temperature_c = Some(temp as f32);
            }
            let mut fan: u32 = 0;
            if (self.get_fan)(self.device, &mut fan) == 0 && fan <= 100 {
                out.fan_percent = Some(fan as f32);
            }
            let mut util = NvmlUtilization::default();
            if (self.get_util)(self.device, &mut util) == 0 {
                out.utilization_percent = Some(util.gpu.min(100) as f32);
            }
            let mut mem = NvmlMemory::default();
            if (self.get_mem)(self.device, &mut mem) == 0 {
                out.memory_used_bytes = Some(mem.used);
                out.memory_total_bytes = Some(mem.total);
            }
            // NVML_CLOCK_GRAPHICS = 0
            let mut clock: u32 = 0;
            if (self.get_clock)(self.device, 0, &mut clock) == 0 && clock > 0 {
                out.clock_mhz = Some(clock);
            }
        }
        out
    }
}

impl Drop for Nvml {
    fn drop(&mut self) {
        unsafe {
            (self.shutdown)();
            FreeLibrary(self.lib);
        }
    }
}

pub struct GpuSensors {
    nvml: Option<Nvml>,
}

impl GpuSensors {
    pub fn load() -> Self {
        Self { nvml: Nvml::load() }
    }

    pub fn name(&self) -> Option<String> {
        self.nvml
            .as_ref()
            .map(|n| n.name.clone())
            .filter(|n| !n.is_empty())
    }

    pub fn sample(&self) -> Option<NvmlSample> {
        self.nvml.as_ref().map(|n| n.sample())
    }

    pub fn active(&self) -> bool {
        self.nvml.is_some()
    }
}
