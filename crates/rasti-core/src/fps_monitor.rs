//! Built-in frame-rate monitoring.
//!
//! RASTI BOOST measures the frame rate itself from the Windows ETW present
//! events that DXGI (Direct3D 10/11/12) and Direct3D 9 emit for every presented
//! frame. The technique is passive: no external app, no DLL injection into
//! games and no shared memory from another product.
//!
//! Starting an ETW trace session needs an elevated process. When the session
//! cannot start, `is_available()` is false and `status()` explains why - no
//! number is ever invented.

#![cfg(windows)]

use std::collections::{HashMap, VecDeque};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;

use windows_sys::core::GUID;
use windows_sys::Win32::Foundation::WIN32_ERROR;
use windows_sys::Win32::System::Diagnostics::Etw::{
    CloseTrace, ControlTraceW, EnableTraceEx2, OpenTraceW, ProcessTrace, StartTraceW, CONTROLTRACE_HANDLE,
    ENABLE_TRACE_PARAMETERS, EVENT_FILTER_DESCRIPTOR, EVENT_FILTER_TYPE_EVENT_ID, EVENT_RECORD,
    EVENT_TRACE_CONTROL_STOP, EVENT_TRACE_LOGFILEW, EVENT_TRACE_PROPERTIES, EVENT_TRACE_REAL_TIME_MODE,
    PROCESS_TRACE_MODE_EVENT_RECORD, PROCESS_TRACE_MODE_REAL_TIME,
};
use windows_sys::Win32::System::Performance::{QueryPerformanceCounter, QueryPerformanceFrequency};

const SESSION_NAME: &str = "RastiBoostFrameMonitor";

// Microsoft-Windows-DXGI {CA11C036-0102-4A2D-A6AD-F03CFED5D3C9}
const DXGI_PROVIDER: GUID = GUID::from_u128(0xca11c036_0102_4a2d_a6ad_f03cfed5d3c9);
// Microsoft-Windows-D3D9 {783ACA0A-790E-4D7F-8451-AA850511C6B9}
const D3D9_PROVIDER: GUID = GUID::from_u128(0x783aca0a_790e_4d7f_8451_aa850511c6b9);

const DXGI_PRESENT_START: u16 = 42;
const D3D9_PRESENT_START: u16 = 1;
const PRESENT_WINDOW_SECS: f64 = 1.0;

#[derive(Debug, Clone)]
pub struct FrameSample {
    pub pid: u32,
    pub fps: f32,
    pub frame_time_ms: f32,
}

#[derive(Default)]
struct PidFrames {
    events: VecDeque<f64>,
}

#[derive(Default)]
struct MonitorState {
    per_pid: HashMap<u32, PidFrames>,
}

struct Ctx {
    qpf: f64,
    state: *const Mutex<MonitorState>,
}

unsafe extern "system" fn on_event(record: *mut EVENT_RECORD) {
    if record.is_null() {
        return;
    }
    let rec = &*record;
    if rec.UserContext.is_null() {
        return;
    }
    let id = rec.EventHeader.EventDescriptor.Id;
    if id != DXGI_PRESENT_START && id != D3D9_PRESENT_START {
        return;
    }
    let pid = rec.EventHeader.ProcessId;
    if pid == 0 {
        return;
    }
    let ctx = &*(rec.UserContext as *const Ctx);
    // The session uses the QPC clock (ClientContext = 1), so the event header
    // timestamp is already in QPC ticks. Fall back to reading the clock now.
    let header_ts = rec.EventHeader.TimeStamp;
    let t = if header_ts > 0 {
        header_ts as f64 / ctx.qpf
    } else {
        let mut qpc: i64 = 0;
        if unsafe { QueryPerformanceCounter(&mut qpc) } == 0 || qpc <= 0 {
            return;
        }
        qpc as f64 / ctx.qpf
    };
    let state = &*ctx.state;
    if let Ok(mut st) = state.lock() {
        let entry = st.per_pid.entry(pid).or_default();
        entry.events.push_back(t);
        while let Some(&front) = entry.events.front() {
            if t - front > 2.0 {
                entry.events.pop_front();
            } else {
                break;
            }
        }
        while entry.events.len() > 8192 {
            entry.events.pop_front();
        }
    }
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn properties_buffer(name: &str) -> Vec<u64> {
    let name_w = wide(name);
    let base = std::mem::size_of::<EVENT_TRACE_PROPERTIES>();
    let total = base + name_w.len() * 2;
    let mut buf: Vec<u64> = vec![0; (total + 7) / 8 + 1];
    unsafe {
        let p = buf.as_mut_ptr() as *mut EVENT_TRACE_PROPERTIES;
        (*p).Wnode.BufferSize = total as u32;
        (*p).Wnode.ClientContext = 1; // QPC clock
        (*p).Wnode.Flags = 0x0002_0000; // WNODE_FLAG_TRACED_GUID
        // System-wide real-time session. Private logger sessions cannot use
        // real-time delivery and only see the calling process, so they cannot
        // measure a game's frames.
        (*p).LogFileMode = EVENT_TRACE_REAL_TIME_MODE;
        (*p).BufferSize = 64;
        (*p).MinimumBuffers = 4;
        (*p).MaximumBuffers = 64;
        (*p).FlushTimer = 1;
        (*p).LoggerNameOffset = base as u32;
        let dst = (buf.as_mut_ptr() as *mut u8).add(base) as *mut u16;
        std::ptr::copy_nonoverlapping(name_w.as_ptr(), dst, name_w.len());
    }
    buf
}

fn stop_session(name: &str) {
    let name_w = wide(name);
    let mut buf = properties_buffer(name);
    unsafe {
        ControlTraceW(
            CONTROLTRACE_HANDLE { Value: 0 },
            name_w.as_ptr(),
            buf.as_mut_ptr() as *mut EVENT_TRACE_PROPERTIES,
            EVENT_TRACE_CONTROL_STOP,
        );
    }
}

#[repr(C)]
struct EventIdFilter {
    filter_in: u8,
    reserved: u8,
    count: u16,
    events: [u16; 2],
}

fn enable_provider(session: CONTROLTRACE_HANDLE, provider: &GUID, ids: [u16; 2]) -> WIN32_ERROR {
    let mut filter = EventIdFilter {
        filter_in: 1,
        reserved: 0,
        count: 2,
        events: ids,
    };
    let mut desc = EVENT_FILTER_DESCRIPTOR {
        Ptr: &mut filter as *mut EventIdFilter as u64,
        Size: std::mem::size_of::<EventIdFilter>() as u32,
        Type: EVENT_FILTER_TYPE_EVENT_ID,
    };
    let params = ENABLE_TRACE_PARAMETERS {
        Version: 1,
        EnableProperty: 0,
        ControlFlags: 0,
        SourceId: GUID::from_u128(0),
        EnableFilterDesc: &mut desc,
        FilterDescCount: 1,
    };
    unsafe {
        // 1 = EVENT_CONTROL_CODE_ENABLE_PROVIDER, 4 = TRACE_LEVEL_INFORMATION
        EnableTraceEx2(
            session,
            provider,
            1,
            4,
            0x8000_0000_0000_0002,
            0,
            0,
            &params,
        )
    }
}

fn run_monitor(
    shared: Arc<Mutex<MonitorState>>,
    qpf: f64,
    available: Arc<AtomicBool>,
    reason: Arc<Mutex<Option<String>>>,
) {
    let fail = |msg: String| {
        if let Ok(mut r) = reason.lock() {
            *r = Some(msg);
        }
    };

    stop_session(SESSION_NAME);
    let name_w = wide(SESSION_NAME);
    let mut props = properties_buffer(SESSION_NAME);
    let mut session = CONTROLTRACE_HANDLE { Value: 0 };
    let mut rc = unsafe {
        StartTraceW(
            &mut session,
            name_w.as_ptr(),
            props.as_mut_ptr() as *mut EVENT_TRACE_PROPERTIES,
        )
    };
    if rc == 183 {
        // ERROR_ALREADY_EXISTS: a stale session from a crashed run. Stop it and retry once.
        stop_session(SESSION_NAME);
        props = properties_buffer(SESSION_NAME);
        session = CONTROLTRACE_HANDLE { Value: 0 };
        rc = unsafe {
            StartTraceW(
                &mut session,
                name_w.as_ptr(),
                props.as_mut_ptr() as *mut EVENT_TRACE_PROPERTIES,
            )
        };
    }
    if rc != 0 {
        let msg = if rc == 5 || rc == 1314 {
            format!(
                "Windows blocked the FPS trace (error {rc}). Windows requires administrator rights for any FPS overlay that reads frames from outside the game."
            )
        } else {
            format!("The frame trace could not start (Windows error {rc}).")
        };
        fail(msg);
        return;
    }

    let rc_dxgi = enable_provider(session, &DXGI_PROVIDER, [DXGI_PRESENT_START, 43]);
    let rc_d3d9 = enable_provider(session, &D3D9_PROVIDER, [D3D9_PRESENT_START, 2]);
    if rc_dxgi != 0 && rc_d3d9 != 0 {
        stop_session(SESSION_NAME);
        fail(format!(
            "The game frame providers could not be enabled (Windows error {rc_dxgi})."
        ));
        return;
    }

    let ctx = Ctx {
        qpf,
        state: Arc::as_ptr(&shared),
    };
    let mut logfile = EVENT_TRACE_LOGFILEW {
        LoggerName: name_w.as_ptr() as *mut u16,
        Context: &ctx as *const Ctx as *mut core::ffi::c_void,
        ..Default::default()
    };
    logfile.Anonymous1.ProcessTraceMode = PROCESS_TRACE_MODE_REAL_TIME | PROCESS_TRACE_MODE_EVENT_RECORD;
    logfile.Anonymous2.EventRecordCallback = Some(on_event);

    unsafe {
        let trace = OpenTraceW(&mut logfile);
        if trace.Value == 0 || trace.Value == u64::MAX {
            stop_session(SESSION_NAME);
            fail("The frame trace could not be opened.".into());
            return;
        }
        available.store(true, Ordering::SeqCst);
        ProcessTrace(&trace, 1, std::ptr::null(), std::ptr::null());
        CloseTrace(trace);
    }
}

pub struct FrameMonitor {
    shared: Arc<Mutex<MonitorState>>,
    available: Arc<AtomicBool>,
    reason: Arc<Mutex<Option<String>>>,
    qpf: f64,
    thread: Option<JoinHandle<()>>,
}

impl FrameMonitor {
    pub fn new() -> Self {
        let shared = Arc::new(Mutex::new(MonitorState::default()));
        let available = Arc::new(AtomicBool::new(false));
        let reason = Arc::new(Mutex::new(None));
        let mut qpf: i64 = 0;
        unsafe {
            QueryPerformanceFrequency(&mut qpf);
        }
        let qpf = if qpf > 0 { qpf as f64 } else { 1.0 };

        let thread = {
            let shared = shared.clone();
            let available = available.clone();
            let reason = reason.clone();
            std::thread::Builder::new()
                .name("rasti-frames".into())
                .spawn(move || run_monitor(shared, qpf, available, reason))
                .ok()
        };

        Self {
            shared,
            available,
            reason,
            qpf,
            thread,
        }
    }

    /// True when the ETW frame session is running.
    pub fn is_available(&self) -> bool {
        self.available.load(Ordering::SeqCst)
    }

    /// Availability plus a human-readable reason when unavailable.
    pub fn status(&self) -> (bool, Option<String>) {
        let ok = self.is_available();
        let reason = self.reason.lock().ok().and_then(|r| r.clone());
        (ok, reason)
    }

    fn now(&self) -> f64 {
        let mut qpc: i64 = 0;
        if unsafe { QueryPerformanceCounter(&mut qpc) } == 0 {
            return 0.0;
        }
        qpc as f64 / self.qpf
    }

    fn window_stats(frames: &VecDeque<f64>, now: f64) -> Option<(f32, f32, usize)> {
        let recent: Vec<f64> = frames
            .iter()
            .cloned()
            .filter(|t| now - *t <= PRESENT_WINDOW_SECS && *t <= now + 0.05)
            .collect();
        if recent.len() < 2 {
            return None;
        }
        let span = recent[recent.len() - 1] - recent[0];
        if span < 0.05 {
            return None;
        }
        let fps = ((recent.len() - 1) as f64 / span) as f32;
        let ft = (span * 1000.0 / (recent.len() - 1) as f64) as f32;
        if !fps.is_finite() || fps <= 0.0 || fps > 2000.0 {
            return None;
        }
        Some((fps, ft, recent.len()))
    }

    /// Current frame rate for a process, or for the busiest presenting process
    /// when the requested one is not presenting.
    pub fn fps_for(&self, pid: Option<u32>) -> Option<FrameSample> {
        if !self.is_available() {
            return None;
        }
        let now = self.now();
        let st = self.shared.lock().ok()?;

        if let Some(pid) = pid {
            if let Some(frames) = st.per_pid.get(&pid) {
                if let Some((fps, ft, _)) = Self::window_stats(&frames.events, now) {
                    return Some(FrameSample {
                        pid,
                        fps,
                        frame_time_ms: ft,
                    });
                }
            }
        }

        let mut best: Option<(u32, f32, f32, usize)> = None;
        for (pid, frames) in st.per_pid.iter() {
            if let Some((fps, ft, count)) = Self::window_stats(&frames.events, now) {
                if best.map(|b| count > b.3).unwrap_or(true) {
                    best = Some((*pid, fps, ft, count));
                }
            }
        }
        best.map(|(pid, fps, ft, _)| FrameSample {
            pid,
            fps,
            frame_time_ms: ft,
        })
    }
}

impl Default for FrameMonitor {
    fn default() -> Self {
        Self::new()
    }
}

impl Drop for FrameMonitor {
    fn drop(&mut self) {
        stop_session(SESSION_NAME);
        if let Some(t) = self.thread.take() {
            let _ = t.join();
        }
    }
}

/// Compute the 1% low FPS from a set of recent frame-rate samples: the mean of
/// the slowest 1% of samples (at least one sample when values exist).
pub fn low_one_percent(values: &[f32]) -> Option<f32> {
    if values.is_empty() {
        return None;
    }
    let mut sorted: Vec<f32> = values.to_vec();
    sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let n = ((sorted.len() as f32) * 0.01).ceil().max(1.0) as usize;
    let n = n.min(sorted.len());
    let sum: f32 = sorted[..n].iter().sum();
    Some(sum / n as f32)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn low_one_percent_picks_slowest_samples() {
        let mut v: Vec<f32> = (1..=100).map(|i| i as f32).collect();
        v.push(1.0);
        // 101 samples -> ceil(1.01) = 2 slowest: 1 and 1
        let low = low_one_percent(&v).unwrap();
        assert!((low - 1.0).abs() < 0.01);
        assert!(low_one_percent(&[]).is_none());
    }

    #[test]
    fn window_stats_computes_fps_and_frame_time() {
        let mut q: VecDeque<f64> = VecDeque::new();
        for i in 0..=100 {
            q.push_back(i as f64 / 100.0);
        }
        let (fps, ft, count) = FrameMonitor::window_stats(&q, 1.0).unwrap();
        assert_eq!(count, 101);
        assert!((fps - 100.0).abs() < 0.5);
        assert!((ft - 10.0).abs() < 0.1);
    }

    /// Live check (run elevated with `cargo test -p rasti-core -- --ignored`).
    #[test]
    #[ignore]
    fn live_frame_monitor_starts_when_elevated() {
        let m = FrameMonitor::new();
        let mut reason = None;
        for _ in 0..50 {
            let (ok, r) = m.status();
            if ok || r.is_some() {
                reason = r;
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(100));
        }
        let (ok, latest) = m.status();
        println!("frame monitor available={ok} reason={:?}", latest.or(reason));
        assert!(ok, "frame monitor must start when elevated");
    }

    #[test]
    fn window_stats_needs_two_frames() {
        let mut q: VecDeque<f64> = VecDeque::new();
        q.push_back(1.0);
        assert!(FrameMonitor::window_stats(&q, 1.0).is_none());
    }
}
