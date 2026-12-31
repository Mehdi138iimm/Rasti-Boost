//! Hardware telemetry.
//!
//! Everything here is *measured*. When a metric cannot be obtained on this
//! machine (no supported GPU counter, no thermal sensor exposed to user mode)
//! the field stays `None` and the UI shows "N/A" - we never fabricate numbers.

#![cfg(windows)]

use crate::gpu_adl::{AdlSample, AmdSensors};
use crate::gpu_nvml::{GpuSensors, NvmlSample};
use crate::types::{CpuStats, DiskStats, GpuStats, MemoryStats, NetworkStats};
use crate::winapi;
use std::time::Instant;
use sysinfo::{Disks, Networks, System};
use windows_sys::Win32::System::Performance::{
    PdhAddEnglishCounterW, PdhCloseQuery, PdhCollectQueryData, PdhGetFormattedCounterArrayW, PdhOpenQueryW,
    PDH_FMT_COUNTERVALUE_ITEM_W, PDH_FMT_DOUBLE, PDH_HQUERY, PDH_HCOUNTER, PDH_MORE_DATA,
};

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

struct PdhCounter {
    handle: PDH_HCOUNTER,
}

pub struct Telemetry {
    query: PDH_HQUERY,
    gpu_util: Option<PdhCounter>,
    gpu_dedicated: Option<PdhCounter>,
    gpu_shared: Option<PdhCounter>,
    thermal: Option<PdhCounter>,
    sensors: GpuSensors,
    amd: AmdSensors,
    gpu_name: String,
    disks: Option<Disks>,
    networks: Option<Networks>,
    last_ts: Instant,
    disk: DiskStats,
    network: NetworkStats,
    gpu: Option<GpuStats>,
    temperature: Option<f32>,
    temperature_source: Option<String>,
}

// PDH handles are only used from the single monitoring thread that owns the
// Telemetry instance; Send is required so it can live inside shared state.
unsafe impl Send for Telemetry {}

impl Telemetry {
    pub fn new() -> Self {
        let mut query: PDH_HQUERY = std::ptr::null_mut();
        let status = unsafe { PdhOpenQueryW(std::ptr::null(), 0, &mut query) };
        let query_ok = status == 0 && !query.is_null();

        let add = |path: &str| -> Option<PdhCounter> {
            if !query_ok {
                return None;
            }
            let mut handle: PDH_HCOUNTER = std::ptr::null_mut();
            let w = wide(path);
            let rc = unsafe { PdhAddEnglishCounterW(query, w.as_ptr(), 0, &mut handle) };
            if rc == 0 && !handle.is_null() {
                Some(PdhCounter { handle })
            } else {
                None
            }
        };

        let gpu_util = add(r"\GPU Engine(*)\Utilization Percentage");
        let gpu_dedicated = add(r"\GPU Adapter Memory(*)\Dedicated Usage");
        let gpu_shared = add(r"\GPU Adapter Memory(*)\Shared Usage");
        let thermal = add(r"\Thermal Zone Information(*)\Temperature");

        // Prime the counters so the first sample is already valid.
        if query_ok {
            unsafe { PdhCollectQueryData(query) };
        }

        // Optional driver sensors: NVIDIA (NVML) or AMD (ADL), whichever is present.
        let sensors = GpuSensors::load();
        let amd = AmdSensors::load();
        let gpu_name = sensors.name().unwrap_or_else(|| {
            winapi::read_hklm_string(
                r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0000",
                "DriverDesc",
            )
            .unwrap_or_else(|| "GPU".to_string())
        });

        Self {
            query,
            gpu_util,
            gpu_dedicated,
            gpu_shared,
            thermal,
            sensors,
            amd,
            gpu_name,
            disks: Disks::new_with_refreshed_list().ok(),
            networks: Networks::new_with_refreshed_list().ok(),
            last_ts: Instant::now(),
            disk: DiskStats { read_bytes_per_sec: 0.0, write_bytes_per_sec: 0.0 },
            network: NetworkStats { rx_bytes_per_sec: 0.0, tx_bytes_per_sec: 0.0 },
            gpu: None,
            temperature: None,
            temperature_source: None,
        }
    }

    /// Sum a wildcard PDH counter, optionally filtering instance names.
    fn sum_counter(&self, counter: &PdhCounter, filter: Option<&str>) -> Option<f64> {
        unsafe {
            let mut size: u32 = 0;
            let mut count: u32 = 0;
            let status = PdhGetFormattedCounterArrayW(
                counter.handle,
                PDH_FMT_DOUBLE,
                &mut size,
                &mut count,
                std::ptr::null_mut(),
            );
            if status != PDH_MORE_DATA || size == 0 {
                return None;
            }
            // Allocate as u64 words so the buffer is 8-byte aligned.
            let mut buf: Vec<u64> = vec![0; (size as usize / 8) + 2];
            let status = PdhGetFormattedCounterArrayW(
                counter.handle,
                PDH_FMT_DOUBLE,
                &mut size,
                &mut count,
                buf.as_mut_ptr() as *mut PDH_FMT_COUNTERVALUE_ITEM_W,
            );
            if status != 0 || count == 0 {
                return None;
            }
            let items = std::slice::from_raw_parts(
                buf.as_ptr() as *const PDH_FMT_COUNTERVALUE_ITEM_W,
                count as usize,
            );
            let mut total = 0.0f64;
            let mut matched = false;
            for item in items {
                if item.FmtValue.CStatus != 0 {
                    continue;
                }
                let name = if item.szName.is_null() {
                    String::new()
                } else {
                    let mut len = 0usize;
                    while *item.szName.add(len) != 0 && len < 512 {
                        len += 1;
                    }
                    String::from_utf16_lossy(std::slice::from_raw_parts(item.szName, len))
                };
                if let Some(f) = filter {
                    if !name.to_ascii_lowercase().contains(f) {
                        continue;
                    }
                }
                let v = item.FmtValue.Anonymous.doubleValue;
                if v.is_finite() && v >= 0.0 {
                    total += v;
                    matched = true;
                }
            }
            if matched {
                Some(total)
            } else {
                None
            }
        }
    }

    /// Return the maximum valid value from a wildcard PDH counter (used for thermal zones).
    fn max_counter(&self, counter: &PdhCounter) -> Option<f64> {
        unsafe {
            let mut size: u32 = 0;
            let mut count: u32 = 0;
            let status = PdhGetFormattedCounterArrayW(
                counter.handle,
                PDH_FMT_DOUBLE,
                &mut size,
                &mut count,
                std::ptr::null_mut(),
            );
            if status != PDH_MORE_DATA || size == 0 {
                return None;
            }
            let mut buf: Vec<u64> = vec![0; (size as usize / 8) + 2];
            let status = PdhGetFormattedCounterArrayW(
                counter.handle,
                PDH_FMT_DOUBLE,
                &mut size,
                &mut count,
                buf.as_mut_ptr() as *mut PDH_FMT_COUNTERVALUE_ITEM_W,
            );
            if status != 0 || count == 0 {
                return None;
            }
            let items = std::slice::from_raw_parts(
                buf.as_ptr() as *const PDH_FMT_COUNTERVALUE_ITEM_W,
                count as usize,
            );
            let mut best: Option<f64> = None;
            for item in items {
                if item.FmtValue.CStatus != 0 {
                    continue;
                }
                let v = item.FmtValue.Anonymous.doubleValue;
                if v.is_finite() && v > 0.0 {
                    best = Some(match best {
                        Some(cur) if cur >= v => cur,
                        _ => v,
                    });
                }
            }
            best
        }
    }

    /// Refresh all telemetry. `sys` is the shared sysinfo instance.
    pub fn refresh(&mut self, sys: &System) -> (CpuStats, MemoryStats, Option<GpuStats>, DiskStats, NetworkStats) {
        let now = Instant::now();
        let dt = now.duration_since(self.last_ts).as_secs_f64().max(0.001);
        self.last_ts = now;

        // --- GPU / thermal via PDH ----------------------------------------
        if !self.query.is_null() {
            unsafe { PdhCollectQueryData(self.query) };
        }

        let nv: Option<NvmlSample> = self.sensors.sample();
        let adl: Option<AdlSample> = if nv.is_some() { None } else { self.amd.sample() };

        let gpu_usage = nv
            .as_ref()
            .and_then(|n| n.utilization_percent)
            .or_else(|| adl.as_ref().and_then(|a| a.utilization_percent))
            .or_else(|| {
                self.gpu_util
                    .as_ref()
                    .and_then(|c| self.sum_counter(c, Some("engtype_3d")))
                    .map(|v| v.clamp(0.0, 100.0) as f32)
            });

        let dedicated = nv
            .as_ref()
            .and_then(|n| n.memory_used_bytes)
            .or_else(|| {
                self.gpu_dedicated
                    .as_ref()
                    .and_then(|c| self.sum_counter(c, None))
                    .map(|v| v.max(0.0) as u64)
            });

        let shared = self
            .gpu_shared
            .as_ref()
            .and_then(|c| self.sum_counter(c, None))
            .map(|v| v.max(0.0) as u64);

        let temperature = nv
            .as_ref()
            .and_then(|n| n.temperature_c)
            .or_else(|| adl.as_ref().and_then(|a| a.temperature_c));
        let fan = nv
            .as_ref()
            .and_then(|n| n.fan_percent)
            .or_else(|| adl.as_ref().and_then(|a| a.fan_percent));
        let clock = nv
            .as_ref()
            .and_then(|n| n.clock_mhz)
            .or_else(|| adl.as_ref().and_then(|a| a.clock_mhz));

        if gpu_usage.is_some()
            || dedicated.is_some()
            || shared.is_some()
            || temperature.is_some()
            || fan.is_some()
            || clock.is_some()
        {
            let name = nv
                .as_ref()
                .map(|n| n.name.clone())
                .filter(|n| !n.is_empty())
                .unwrap_or_else(|| self.gpu_name.clone());
            self.gpu = Some(GpuStats {
                name,
                usage_percent: gpu_usage,
                dedicated_bytes: dedicated,
                memory_total_bytes: nv.as_ref().and_then(|n| n.memory_total_bytes),
                shared_bytes: shared,
                temperature_c: temperature,
                fan_percent: fan,
                clock_mhz: clock,
                source: if nv.is_some() {
                    "NVML (NVIDIA driver sensors)".into()
                } else if adl.is_some() {
                    "ADL (AMD driver sensors)".into()
                } else {
                    "PDH (GPU Engine / GPU Adapter Memory)".into()
                },
            });
        } else {
            self.gpu = None;
        }

        // --- Temperature ---------------------------------------------------
        if let Some(c) = self.thermal.as_ref() {
            if let Some(raw) = self.max_counter(c) {
                // Windows Thermal Zone Information reports Kelvin (e.g. 313 K),
                // while some ACPI implementations report deci-Kelvin (e.g. 3132).
                let celsius = if raw > 1000.0 {
                    raw / 10.0 - 273.15
                } else if raw > 200.0 {
                    raw - 273.15
                } else {
                    raw
                };
                if celsius.is_finite() && celsius > 5.0 && celsius < 115.0 {
                    self.temperature = Some(celsius as f32);
                    self.temperature_source = Some("PDH Thermal Zone Information".into());
                }
            }
        }

        // --- Disk & network rates ------------------------------------------
        let mut read = 0u64;
        let mut write = 0u64;
        if let Some(disks) = self.disks.as_mut() {
            disks.refresh(true);
            for d in disks.iter() {
                let u = d.usage();
                read += u.read_bytes;
                write += u.written_bytes;
            }
        }
        self.disk = DiskStats {
            read_bytes_per_sec: read as f64 / dt,
            write_bytes_per_sec: write as f64 / dt,
        };

        let mut rx = 0u64;
        let mut tx = 0u64;
        if let Some(networks) = self.networks.as_mut() {
            networks.refresh(true);
            for (_name, n) in networks.iter() {
                rx += n.received();
                tx += n.transmitted();
            }
        }
        self.network = NetworkStats {
            rx_bytes_per_sec: rx as f64 / dt,
            tx_bytes_per_sec: tx as f64 / dt,
        };

        // --- CPU / memory from sysinfo --------------------------------------
        let per_core: Vec<f32> = sys.cpus().iter().map(|c| c.usage()).collect();
        let cpu = CpuStats {
            usage_percent: sys.global_cpu_usage().clamp(0.0, 100.0),
            core_count: per_core.len(),
            per_core,
            frequency_mhz: sys.cpus().first().map(|c| c.frequency()).unwrap_or(0),
            temperature_c: self.temperature,
            temperature_source: self.temperature_source.clone(),
        };

        let total = sys.total_memory();
        let used = sys.used_memory();
        let available = sys.available_memory();
        let swap_total = sys.total_swap();
        let swap_used = sys.used_swap();
        let memory = MemoryStats {
            total_bytes: total,
            used_bytes: used,
            available_bytes: available,
            percent: if total > 0 { (used as f32 / total as f32) * 100.0 } else { 0.0 },
            swap_total_bytes: swap_total,
            swap_used_bytes: swap_used,
            // sysinfo does not expose commit charge; used RAM + swap is the
            // closest honest approximation of commit on Windows.
            commit_used_bytes: used.saturating_add(swap_used),
            commit_limit_bytes: total.saturating_add(swap_total),
        };

        (cpu, memory, self.gpu.clone(), self.disk.clone(), self.network.clone())
    }
}

impl Drop for Telemetry {
    fn drop(&mut self) {
        if !self.query.is_null() {
            unsafe { PdhCloseQuery(self.query) };
        }
    }
}

impl Default for Telemetry {
    fn default() -> Self {
        Self::new()
    }
}
