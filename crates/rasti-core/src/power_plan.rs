//! Safe, reversible Windows power-plan switching for gaming sessions.
//!
//! Switching from *Balanced* to *High performance* during gameplay reduces CPU
//! frequency ramp-up latency and core-parking stutter on low-end and older
//! multi-core processors. The previous active scheme GUID is persisted to disk
//! before switching so that even after an unexpected crash, the next startup
//! restores the user's original power plan.
//!
//! Every `powercfg.exe` invocation uses `CREATE_NO_WINDOW` so no console window
//! ever flashes on screen.

use std::fs;
use std::path::PathBuf;

use crate::configuration;

/// Standard Windows GUID for the built-in *High performance* power scheme.
pub const HIGH_PERFORMANCE_GUID: &str = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c";

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn state_path() -> PathBuf {
    configuration::data_dir().join("power_plan.restore")
}

/// Extract the first canonical Windows GUID (8-4-4-4-12 hex) from text.
pub fn parse_guid(output: &str) -> Option<String> {
    for token in output.split_whitespace() {
        let cleaned = token.trim_matches(|c: char| !c.is_ascii_hexdigit() && c != '-');
        if is_valid_guid(cleaned) {
            return Some(cleaned.to_ascii_lowercase());
        }
    }
    None
}

pub fn is_valid_guid(s: &str) -> bool {
    let parts: Vec<&str> = s.split('-').collect();
    if parts.len() != 5 {
        return false;
    }
    let expected = [8, 4, 4, 4, 12];
    parts
        .iter()
        .zip(expected.iter())
        .all(|(p, &len)| p.len() == len && p.chars().all(|c| c.is_ascii_hexdigit()))
}

#[cfg(windows)]
fn run_powercfg(args: &[&str]) -> Result<String, String> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    let out = Command::new("powercfg.exe")
        .args(args)
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("failed to run powercfg: {e}"))?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr);
        return Err(format!("powercfg exited with {}: {}", out.status, err.trim()));
    }
    Ok(String::from_utf8_lossy(&out.stdout).to_string())
}

/// Query the currently active Windows power scheme GUID.
#[cfg(windows)]
pub fn active_guid() -> Result<String, String> {
    let out = run_powercfg(&["/getactivescheme"])?;
    parse_guid(&out).ok_or_else(|| "could not parse active power scheme GUID".into())
}

#[cfg(not(windows))]
pub fn active_guid() -> Result<String, String> {
    Err("power plan switching is only supported on Windows".into())
}

/// Check whether the *High performance* scheme is available on this machine.
#[cfg(windows)]
pub fn has_high_performance() -> bool {
    run_powercfg(&["/list"])
        .map(|s| s.to_ascii_lowercase().contains(HIGH_PERFORMANCE_GUID))
        .unwrap_or(false)
}

#[cfg(not(windows))]
pub fn has_high_performance() -> bool {
    false
}

/// Switch to *High performance* if available and not already active.
/// Returns `Ok(Some(prev_guid))` when a switch occurred, `Ok(None)` if already
/// active or unavailable.
#[cfg(windows)]
pub fn activate_high_performance() -> Result<Option<String>, String> {
    if !has_high_performance() {
        return Ok(None);
    }
    let current = active_guid()?;
    if current.eq_ignore_ascii_case(HIGH_PERFORMANCE_GUID) {
        return Ok(None);
    }
    let path = state_path();
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    // Only record the original GUID once per active session, and only after the
    // switch succeeded - a failed switch must not leave a restore file behind.
    let had_pending = path.exists();
    run_powercfg(&["/setactive", HIGH_PERFORMANCE_GUID])?;
    if !had_pending {
        fs::write(&path, &current)
            .map_err(|e| format!("failed to persist previous power plan: {e}"))?;
    }
    Ok(Some(current))
}

#[cfg(not(windows))]
pub fn activate_high_performance() -> Result<Option<String>, String> {
    Ok(None)
}

/// Restore the previously saved Windows power plan, if one exists on disk.
/// Returns `Ok(Some(restored_guid))` when a restore occurred.
#[cfg(windows)]
pub fn restore_previous() -> Result<Option<String>, String> {
    let path = state_path();
    if !path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&path)
        .map_err(|e| format!("failed to read saved power plan: {e}"))?;
    let prev = raw.trim().to_ascii_lowercase();
    if !is_valid_guid(&prev) {
        let _ = fs::remove_file(&path);
        return Ok(None);
    }
    run_powercfg(&["/setactive", &prev])?;
    let _ = fs::remove_file(&path);
    Ok(Some(prev))
}

#[cfg(not(windows))]
pub fn restore_previous() -> Result<Option<String>, String> {
    Ok(None)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_windows_powercfg_output() {
        let sample = "Power Scheme GUID: 381b4222-f694-41f0-9685-ff5bb260df2e  (Balanced)\r\n";
        assert_eq!(
            parse_guid(sample).as_deref(),
            Some("381b4222-f694-41f0-9685-ff5bb260df2e")
        );
    }

    #[test]
    fn rejects_invalid_guid() {
        assert!(!is_valid_guid("not-a-guid"));
        assert!(!is_valid_guid("381b4222-f694-41f0-9685-ff5bb260df2"));
        assert_eq!(parse_guid("Power Scheme GUID: none"), None);
    }
}
