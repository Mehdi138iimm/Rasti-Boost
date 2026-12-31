//! Lightweight network latency (ping) measurement for the OSD.
//!
//! One background thread sends a single ICMP echo every two seconds to the
//! configured host (default 8.8.8.8). The measured round-trip time is shared
//! with the monitoring loop; failures are stored as `None`.

#![cfg(windows)]

use std::net::{IpAddr, ToSocketAddrs};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::Duration;

use windows_sys::Win32::NetworkManagement::IpHelper::{
    IcmpCloseHandle, IcmpCreateFile, IcmpSendEcho, ICMP_ECHO_REPLY, IP_OPTION_INFORMATION,
};

const DEFAULT_HOST: &str = "8.8.8.8";
const INTERVAL: Duration = Duration::from_secs(2);
const TIMEOUT_MS: u32 = 500;

pub fn clean_host(raw: &str) -> String {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | ':'))
        .take(64)
        .collect();
    if cleaned.is_empty() {
        DEFAULT_HOST.to_string()
    } else {
        cleaned
    }
}

fn ping_once(handle: windows_sys::Win32::Foundation::HANDLE, host: &str) -> Option<f32> {
    let target = format!("{host}:0")
        .to_socket_addrs()
        .ok()?
        .find_map(|addr| match addr.ip() {
            IpAddr::V4(v4) => Some(v4),
            IpAddr::V6(_) => None,
        })?;
    let ip = u32::from_ne_bytes(target.octets());
    let request = [0x52u8; 32];
    let mut reply_buf = [0u64; 64];
    // A TTL of 0 makes the echo expire at the first hop (IP_TTL_EXPIRED_TRANSIT).
    let options = IP_OPTION_INFORMATION {
        Ttl: 128,
        Tos: 0,
        Flags: 0,
        OptionsSize: 0,
        OptionsData: std::ptr::null_mut(),
    };
    let n = unsafe {
        IcmpSendEcho(
            handle,
            ip,
            request.as_ptr() as *const core::ffi::c_void,
            request.len() as u16,
            &options,
            reply_buf.as_mut_ptr() as *mut core::ffi::c_void,
            (reply_buf.len() * 8) as u32,
            TIMEOUT_MS,
        )
    };
    if n == 0 {
        return None;
    }
    let reply = unsafe { &*(reply_buf.as_ptr() as *const ICMP_ECHO_REPLY) };
    if reply.Status == 0 {
        Some(reply.RoundTripTime as f32)
    } else {
        None
    }
}

pub struct PingMonitor {
    value: Arc<Mutex<Option<f32>>>,
    host: Arc<Mutex<String>>,
    stop: Arc<AtomicBool>,
    thread: Option<JoinHandle<()>>,
}

impl PingMonitor {
    pub fn new() -> Self {
        let value: Arc<Mutex<Option<f32>>> = Arc::new(Mutex::new(None));
        let host = Arc::new(Mutex::new(DEFAULT_HOST.to_string()));
        let stop = Arc::new(AtomicBool::new(false));
        let thread = {
            let value = value.clone();
            let host = host.clone();
            let stop = stop.clone();
            std::thread::Builder::new()
                .name("rasti-ping".into())
                .spawn(move || {
                    let handle = unsafe { IcmpCreateFile() };
                    if handle.is_null() || handle == !0usize as _ {
                        return;
                    }
                    loop {
                        let target = host.lock().map(|h| h.clone()).unwrap_or_else(|_| DEFAULT_HOST.into());
                        let rtt = ping_once(handle, &target);
                        if let Ok(mut v) = value.lock() {
                            *v = rtt;
                        }
                        let mut waited = 0u64;
                        while waited < INTERVAL.as_millis() as u64 {
                            if stop.load(Ordering::SeqCst) {
                                unsafe { IcmpCloseHandle(handle) };
                                return;
                            }
                            std::thread::sleep(Duration::from_millis(100));
                            waited += 100;
                        }
                    }
                })
                .ok()
        };

        Self {
            value,
            host,
            stop,
            thread,
        }
    }

    pub fn set_host(&self, raw: &str) {
        if let Ok(mut h) = self.host.lock() {
            *h = clean_host(raw);
        }
    }

    pub fn value(&self) -> Option<f32> {
        self.value.lock().ok().and_then(|v| *v)
    }
}

impl Default for PingMonitor {
    fn default() -> Self {
        Self::new()
    }
}

impl Drop for PingMonitor {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
        if let Some(t) = self.thread.take() {
            let _ = t.join();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::clean_host;

    /// Live ICMP check (run with `cargo test -p rasti-core -- --ignored`).
    #[test]
    #[ignore]
    fn live_ping_gets_a_reply() {
        let mon = super::PingMonitor::new();
        let mut got = None;
        for _ in 0..30 {
            got = mon.value();
            if got.is_some() {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(100));
        }
        assert!(got.is_some(), "ping must return a value");
    }

    #[test]
    fn host_is_sanitised() {
        assert_eq!(clean_host(" 1.1.1.1 "), "1.1.1.1");
        assert_eq!(clean_host("bad host; rm -rf"), "badhostrm-rf");
        assert_eq!(clean_host("!!!"), "8.8.8.8");
    }
}
