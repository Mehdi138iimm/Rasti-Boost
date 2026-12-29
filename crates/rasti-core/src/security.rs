//! Security helpers: input validation for everything that crosses the Tauri
//! command boundary, plus a few defensive rules.

use crate::types::{AppConfig, OptimizationMode, PriorityClass};

/// Maximum length for any string coming from the frontend.
pub const MAX_STR: usize = 1024;

pub fn validate_pid(pid: u32) -> Result<u32, String> {
    if pid == 0 || pid == 4 {
        return Err("PID 0/4 are kernel components and cannot be managed.".into());
    }
    if pid == std::process::id() {
        return Err("RASTI BOOST refuses to manage its own process.".into());
    }
    Ok(pid)
}

pub fn validate_name(name: &str) -> Result<String, String> {
    let t = name.trim();
    if t.is_empty() {
        return Err("Process name cannot be empty.".into());
    }
    if t.len() > 260 {
        return Err("Process name is too long.".into());
    }
    if t.contains('\0') || t.contains('\n') || t.contains('\r') {
        return Err("Process name contains invalid characters.".into());
    }
    Ok(t.to_string())
}

pub fn validate_path(path: &str) -> Result<String, String> {
    let t = path.trim().trim_matches('"');
    if t.is_empty() || t.len() > MAX_STR {
        return Err("Invalid path.".into());
    }
    if t.contains('\0') {
        return Err("Path contains a null byte.".into());
    }
    let lower = t.to_ascii_lowercase();
    if !lower.ends_with(".exe") {
        return Err("Only .exe files can be registered.".into());
    }
    Ok(t.to_string())
}

pub fn validate_priority(p: PriorityClass) -> Result<PriorityClass, String> {
    if p == PriorityClass::Realtime {
        return Err("REALTIME priority is never allowed.".into());
    }
    Ok(p)
}

pub fn validate_mode_key(key: &str) -> Result<OptimizationMode, String> {
    match key {
        "safe" => Ok(OptimizationMode::Safe),
        "balanced" => Ok(OptimizationMode::Balanced),
        "advanced" => Ok(OptimizationMode::Advanced),
        _ => Err(format!("Unknown optimization mode: {key}")),
    }
}

pub fn validate_targets(targets: &[String], cfg: &AppConfig) -> Result<Vec<String>, String> {
    let mut out = Vec::new();
    for t in targets {
        let n = validate_name(t)?;
        let l = n.to_ascii_lowercase();
        if l.starts_with("rastiboost") {
            continue;
        }
        // Critical Windows processes can never be added as targets.
        if crate::process_protection::is_system_critical_name(&l) {
            continue;
        }
        if cfg.allowlist.iter().any(|a| a.eq_ignore_ascii_case(&n)) {
            continue;
        }
        if !out.iter().any(|x: &String| x.eq_ignore_ascii_case(&n)) {
            out.push(n);
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_kernel_pids() {
        assert!(validate_pid(0).is_err());
        assert!(validate_pid(4).is_err());
        assert!(validate_pid(std::process::id()).is_err());
        assert!(validate_pid(1234).is_ok());
    }

    #[test]
    fn rejects_realtime() {
        assert!(validate_priority(PriorityClass::Realtime).is_err());
        assert!(validate_priority(PriorityClass::BelowNormal).is_ok());
    }

    #[test]
    fn path_must_be_exe() {
        assert!(validate_path(r"D:\Games\game.exe").is_ok());
        assert!(validate_path(r"D:\Games\game.bat").is_err());
        assert!(validate_path("").is_err());
    }

    #[test]
    fn targets_are_filtered() {
        let cfg = AppConfig::default();
        let out = validate_targets(
            &[
                "lsass.exe".into(),
                "RastiBoost.exe".into(),
                "chrome.exe".into(),
                "CHROME.EXE".into(),
            ],
            &cfg,
        )
        .unwrap();
        assert_eq!(out, vec!["chrome.exe".to_string()]);
    }
}
