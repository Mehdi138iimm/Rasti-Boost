//! Configuration and on-disk locations.
//!
//! RASTI BOOST keeps *everything* on the D: drive by default
//! (`D:\RastiBoost\data`) so it never touches the Windows user profile unless
//! D: is unavailable. Override with the `RASTI_DATA_DIR` environment variable.

use crate::types::AppConfig;
use std::path::PathBuf;

pub const APP_DIR_NAME: &str = "RastiBoost";

fn ensure_dir(p: &PathBuf) -> Result<(), String> {
    std::fs::create_dir_all(p).map_err(|e| format!("cannot create {}: {e}", p.display()))?;
    let probe = p.join(".write-test");
    std::fs::write(&probe, b"ok").map_err(|e| format!("not writable {}: {e}", p.display()))?;
    let _ = std::fs::remove_file(&probe);
    Ok(())
}

/// Directory that holds config.json, rasti.db and logs.
pub fn data_dir() -> PathBuf {
    if let Ok(custom) = std::env::var("RASTI_DATA_DIR") {
        let p = PathBuf::from(custom);
        if ensure_dir(&p).is_ok() {
            return p;
        }
    }

    // Portable mode: if a `portable.flag` file sits next to the executable,
    // keep all user data inside that folder instead of a fixed location.
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            if dir.join("portable.flag").is_file() {
                let p = dir.join("data");
                if ensure_dir(&p).is_ok() {
                    return p;
                }
            }
        }
    }

    let mut candidates: Vec<PathBuf> = vec![PathBuf::from(r"D:\RastiBoost\data")];
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        candidates.push(PathBuf::from(local).join(APP_DIR_NAME).join("data"));
    }
    if let Ok(profile) = std::env::var("USERPROFILE") {
        candidates.push(PathBuf::from(profile).join(APP_DIR_NAME).join("data"));
    }
    for c in &candidates {
        if ensure_dir(c).is_ok() {
            return c.clone();
        }
    }
    PathBuf::from(".")
}

pub fn config_path() -> PathBuf {
    data_dir().join("config.json")
}

pub fn db_path() -> PathBuf {
    data_dir().join("rasti.db")
}

pub fn log_dir() -> PathBuf {
    let p = data_dir().join("logs");
    let _ = std::fs::create_dir_all(&p);
    p
}

/// Clamp values that come from disk / the UI so a bad config cannot hurt the
/// monitoring loop.
pub fn sanitise(cfg: &mut AppConfig) {
    cfg.monitoring_interval_ms = cfg.monitoring_interval_ms.clamp(500, 10_000);
    cfg.graph_interval_ms = cfg.graph_interval_ms.clamp(500, 10_000);
    cfg.osd.opacity = cfg.osd.opacity.clamp(0.2, 1.0);
    cfg.osd.scale = cfg.osd.scale.clamp(0.6, 2.5);
    if !matches!(
        cfg.osd.position.as_str(),
        "top_left" | "top_center" | "top_right" | "bottom_left" | "bottom_right"
    ) {
        cfg.osd.position = "top_left".into();
    }
    let host: String = cfg
        .osd
        .ping_host
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | ':'))
        .take(64)
        .collect();
    cfg.osd.ping_host = if host.is_empty() { "8.8.8.8".into() } else { host };
    cfg.sync_dir = cfg
        .sync_dir
        .take()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    cfg.cpu_warn_threshold = cfg.cpu_warn_threshold.clamp(10.0, 99.0);
    cfg.ram_warn_threshold = cfg.ram_warn_threshold.clamp(10.0, 99.0);
    if cfg.language != "fa" && cfg.language != "en" {
        cfg.language = "fa".into();
    }
    // Never allow the app's own executable or core Windows binaries on the
    // optimization target list.
    cfg.approved_targets.retain(|t| {
        let l = t.to_ascii_lowercase();
        !l.is_empty()
            && !l.starts_with("rastiboost")
            && !matches!(l.as_str(), "lsass.exe" | "csrss.exe" | "smss.exe" | "wininit.exe" | "services.exe" | "winlogon.exe")
    });
    cfg.approved_targets.sort();
    cfg.approved_targets.dedup();
    cfg.allowlist.sort();
    cfg.allowlist.dedup();
}

pub fn load() -> AppConfig {
    let path = config_path();
    match std::fs::read_to_string(&path) {
        Ok(text) => match serde_json::from_str::<AppConfig>(&text) {
            Ok(mut cfg) => {
                sanitise(&mut cfg);
                cfg
            }
            Err(e) => {
                tracing::warn!("config.json is corrupt ({e}); falling back to defaults");
                let mut cfg = AppConfig::default();
                sanitise(&mut cfg);
                cfg
            }
        },
        Err(_) => {
            let mut cfg = AppConfig::default();
            sanitise(&mut cfg);
            cfg
        }
    }
}

pub fn save(cfg: &AppConfig) -> Result<(), String> {
    let path = config_path();
    let text = serde_json::to_string_pretty(cfg).map_err(|e| e.to_string())?;
    // Atomic-ish write: temp file then rename.
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, text).map_err(|e| format!("cannot write config: {e}"))?;
    std::fs::rename(&tmp, &path).map_err(|e| format!("cannot replace config: {e}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitise_clamps_intervals() {
        let mut cfg = AppConfig::default();
        cfg.monitoring_interval_ms = 10;
        cfg.graph_interval_ms = 999_999;
        cfg.language = "de".into();
        sanitise(&mut cfg);
        assert_eq!(cfg.monitoring_interval_ms, 500);
        assert_eq!(cfg.graph_interval_ms, 10_000);
        assert_eq!(cfg.language, "fa");
    }

    #[test]
    fn sanitise_removes_dangerous_targets() {
        let mut cfg = AppConfig::default();
        cfg.approved_targets = vec!["lsass.exe".into(), "RastiBoost.exe".into(), "chrome.exe".into()];
        sanitise(&mut cfg);
        assert_eq!(cfg.approved_targets, vec!["chrome.exe".to_string()]);
    }
}
