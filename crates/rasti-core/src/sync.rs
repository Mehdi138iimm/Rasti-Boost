//! Shared profiles and cloud-folder sync.
//!
//! * A shared profile is a small JSON file a user can send to a friend.
//! * A sync folder is any folder that a cloud client already syncs (OneDrive,
//!   Google Drive, Dropbox, ...). RASTI BOOST writes one JSON file there; no
//!   account, server or internet connection of its own is needed.

use crate::database::now_ts;
use crate::types::{AppConfig, GameEntry, GameProfile, OptimizationMode};
use serde::{Deserialize, Serialize};
use std::path::Path;

pub const SYNC_FILE: &str = "rasti-boost-sync.json";
pub const SYNC_FORMAT: &str = "rasti-boost-sync";
pub const PROFILE_FORMAT: &str = "rasti-boost-profile";
pub const FORMAT_VERSION: u32 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncProfile {
    pub name: String,
    pub mode: OptimizationMode,
    #[serde(default)]
    pub targets: Vec<String>,
    #[serde(default)]
    pub overlays: Vec<String>,
    #[serde(default)]
    pub auto_apply: bool,
    #[serde(default)]
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncGame {
    pub name: String,
    pub exe_path: String,
    pub exe_name: String,
    #[serde(default)]
    pub profile_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncPayload {
    pub format: String,
    pub version: u32,
    pub exported_at: i64,
    pub config: AppConfig,
    #[serde(default)]
    pub profiles: Vec<SyncProfile>,
    #[serde(default)]
    pub games: Vec<SyncGame>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SyncSummary {
    /// True for export, false for import.
    pub exported: bool,
    pub profiles: usize,
    pub games: usize,
    pub path: String,
    pub exported_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SharedProfileFile {
    pub format: String,
    pub version: u32,
    pub name: String,
    pub mode: OptimizationMode,
    #[serde(default)]
    pub targets: Vec<String>,
    #[serde(default)]
    pub overlays: Vec<String>,
    #[serde(default)]
    pub auto_apply: bool,
    #[serde(default)]
    pub notes: String,
}

pub fn profile_to_sync(p: &GameProfile) -> SyncProfile {
    SyncProfile {
        name: p.name.clone(),
        mode: p.mode,
        targets: p.targets.clone(),
        overlays: p.overlays.clone(),
        auto_apply: p.auto_apply,
        notes: p.notes.clone(),
    }
}

pub fn sync_file_path(dir: &str) -> Result<std::path::PathBuf, String> {
    let d = Path::new(dir.trim());
    if dir.trim().is_empty() || !d.is_dir() {
        return Err("The sync folder does not exist.".into());
    }
    Ok(d.join(SYNC_FILE))
}

pub fn build_payload(cfg: &AppConfig, profiles: &[GameProfile], games: &[GameEntry]) -> SyncPayload {
    SyncPayload {
        format: SYNC_FORMAT.into(),
        version: FORMAT_VERSION,
        exported_at: now_ts(),
        config: cfg.clone(),
        profiles: profiles.iter().map(profile_to_sync).collect(),
        games: games
            .iter()
            .map(|g| SyncGame {
                name: g.name.clone(),
                exe_path: g.exe_path.clone(),
                exe_name: g.exe_name.clone(),
                profile_name: g.profile_name.clone(),
            })
            .collect(),
    }
}

pub fn export(dir: &str, cfg: &AppConfig, profiles: &[GameProfile], games: &[GameEntry]) -> Result<SyncSummary, String> {
    let path = sync_file_path(dir)?;
    let payload = build_payload(cfg, profiles, games);
    let text = serde_json::to_string_pretty(&payload).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, text).map_err(|e| format!("cannot write sync file: {e}"))?;
    std::fs::rename(&tmp, &path).map_err(|e| format!("cannot replace sync file: {e}"))?;
    Ok(SyncSummary {
        exported: true,
        profiles: payload.profiles.len(),
        games: payload.games.len(),
        path: path.to_string_lossy().to_string(),
        exported_at: payload.exported_at,
    })
}

pub fn read(dir: &str) -> Result<SyncPayload, String> {
    let path = sync_file_path(dir)?;
    let text = std::fs::read_to_string(&path).map_err(|e| format!("cannot read sync file: {e}"))?;
    let payload: SyncPayload = serde_json::from_str(&text).map_err(|e| format!("sync file is not valid: {e}"))?;
    if payload.format != SYNC_FORMAT {
        return Err("This file is not a RASTI BOOST sync file.".into());
    }
    if payload.version > FORMAT_VERSION {
        return Err("This sync file was made by a newer version of RASTI BOOST.".into());
    }
    Ok(payload)
}

pub fn shared_profile_to_json(p: &GameProfile) -> Result<String, String> {
    let file = SharedProfileFile {
        format: PROFILE_FORMAT.into(),
        version: FORMAT_VERSION,
        name: p.name.clone(),
        mode: p.mode,
        targets: p.targets.clone(),
        overlays: p.overlays.clone(),
        auto_apply: p.auto_apply,
        notes: p.notes.clone(),
    };
    serde_json::to_string_pretty(&file).map_err(|e| e.to_string())
}

pub fn shared_profile_from_json(text: &str) -> Result<SyncProfile, String> {
    let file: SharedProfileFile = serde_json::from_str(text).map_err(|e| format!("profile file is not valid: {e}"))?;
    if file.format != PROFILE_FORMAT {
        return Err("This file is not a RASTI BOOST profile.".into());
    }
    if file.version > FORMAT_VERSION {
        return Err("This profile was made by a newer version of RASTI BOOST.".into());
    }
    Ok(SyncProfile {
        name: file.name,
        mode: file.mode,
        targets: file.targets,
        overlays: file.overlays,
        auto_apply: file.auto_apply,
        notes: file.notes,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn profile() -> GameProfile {
        GameProfile {
            id: 7,
            name: "Shared FPS".into(),
            mode: OptimizationMode::Balanced,
            targets: vec!["chrome.exe".into()],
            overlays: vec!["discord".into()],
            auto_apply: true,
            is_default: false,
            notes: "test".into(),
            created_at: 0,
        }
    }

    #[test]
    fn shared_profile_roundtrip() {
        let json = shared_profile_to_json(&profile()).unwrap();
        let back = shared_profile_from_json(&json).unwrap();
        assert_eq!(back.name, "Shared FPS");
        assert_eq!(back.targets, vec!["chrome.exe".to_string()]);
        assert!(back.auto_apply);
    }

    #[test]
    fn foreign_json_is_rejected() {
        assert!(shared_profile_from_json("{\"format\":\"other\"}").is_err());
        assert!(shared_profile_from_json("not json").is_err());
    }

    #[test]
    fn sync_roundtrip_in_temp_dir() {
        let dir = std::env::temp_dir().join(format!("rasti-sync-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let dir_s = dir.to_string_lossy().to_string();
        let cfg = AppConfig::default();
        let sum = export(&dir_s, &cfg, &[profile()], &[]).unwrap();
        assert!(sum.exported);
        assert_eq!(sum.profiles, 1);
        let payload = read(&dir_s).unwrap();
        assert_eq!(payload.profiles.len(), 1);
        assert_eq!(payload.profiles[0].name, "Shared FPS");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
