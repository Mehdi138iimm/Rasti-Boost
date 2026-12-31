//! Smart disk cleaner.
//!
//! Scans only well-known junk locations (user temp, Windows temp, browser
//! caches, crash dumps, Windows error reports and DirectX shader caches) and
//! deletes only files that are older than one hour. It never touches program
//! folders, documents, the registry or files that are currently in use.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::time::SystemTime;

const MIN_AGE_SECS: u64 = 3600;
const MAX_DEPTH: usize = 8;
const MAX_FILES: usize = 80_000;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CleanCategory {
    pub id: String,
    pub bytes: u64,
    pub files: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct CleanReport {
    pub categories: Vec<CleanCategory>,
    pub total_bytes: u64,
    pub total_files: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct CleanResult {
    pub freed_bytes: u64,
    pub deleted_files: u64,
    pub failed_files: u64,
}

pub const CATEGORY_IDS: [&str; 6] = [
    "user_temp",
    "windows_temp",
    "browser_cache",
    "crash_dumps",
    "wer_reports",
    "shader_cache",
];

fn env_path(key: &str) -> Option<PathBuf> {
    std::env::var_os(key).map(PathBuf::from).filter(|p| !p.as_os_str().is_empty())
}

fn roots_for(id: &str) -> Vec<PathBuf> {
    let local = env_path("LOCALAPPDATA");
    let system_root = env_path("SystemRoot");
    match id {
        "user_temp" => {
            let mut out = Vec::new();
            if let Some(t) = env_path("TEMP") {
                out.push(t);
            }
            if let Some(t) = env_path("TMP") {
                if !out.contains(&t) {
                    out.push(t);
                }
            }
            out
        }
        "windows_temp" => system_root.map(|r| vec![r.join("Temp")]).unwrap_or_default(),
        "browser_cache" => {
            let Some(local) = local else {
                return Vec::new();
            };
            let profiles = [
                r"Google\Chrome\User Data\Default",
                r"Microsoft\Edge\User Data\Default",
                r"BraveSoftware\Brave-Browser\User Data\Default",
                r"Vivaldi\User Data\Default",
                r"Opera Software\Opera Stable",
            ];
            let sub = ["Cache", "Code Cache", "GPUCache", "Service Worker\\CacheStorage"];
            let mut out = Vec::new();
            for profile in profiles {
                for s in sub {
                    out.push(local.join(profile).join(s));
                }
            }
            out
        }
        "crash_dumps" => local.map(|l| vec![l.join("CrashDumps")]).unwrap_or_default(),
        "wer_reports" => env_path("ProgramData")
            .map(|p| {
                vec![
                    p.join(r"Microsoft\Windows\WER\ReportArchive"),
                    p.join(r"Microsoft\Windows\WER\ReportQueue"),
                ]
            })
            .unwrap_or_default(),
        "shader_cache" => local
            .map(|l| {
                vec![
                    l.join("D3DSCache"),
                    l.join(r"NVIDIA\DXCache"),
                    l.join(r"AMD\DxCache"),
                ]
            })
            .unwrap_or_default(),
        _ => Vec::new(),
    }
}

fn extension_ok(_id: &str, _path: &Path) -> bool {
    true
}

fn is_old_enough(meta: &std::fs::Metadata) -> bool {
    meta.modified()
        .ok()
        .and_then(|m| SystemTime::now().duration_since(m).ok())
        .map(|age| age.as_secs() >= MIN_AGE_SECS)
        .unwrap_or(false)
}

fn walk_files<F: FnMut(&Path, u64)>(dir: &Path, depth: usize, counter: &mut usize, on_file: &mut F) {
    if depth > MAX_DEPTH || *counter >= MAX_FILES {
        return;
    }
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        if *counter >= MAX_FILES {
            return;
        }
        let path = entry.path();
        let Ok(ft) = entry.file_type() else {
            continue;
        };
        if ft.is_symlink() {
            continue;
        }
        if ft.is_dir() {
            walk_files(&path, depth + 1, counter, on_file);
        } else if ft.is_file() {
            let Ok(meta) = entry.metadata() else {
                continue;
            };
            if meta.len() == 0 || !is_old_enough(&meta) {
                continue;
            }
            *counter += 1;
            on_file(&path, meta.len());
        }
    }
}

fn scan_category(id: &str) -> CleanCategory {
    let mut bytes = 0u64;
    let mut files = 0u64;
    let mut counter = 0usize;
    for root in roots_for(id) {
        if !root.is_dir() {
            continue;
        }
        walk_files(&root, 0, &mut counter, &mut |path, len| {
            if extension_ok(id, path) {
                bytes += len;
                files += 1;
            }
        });
    }
    CleanCategory {
        id: id.to_string(),
        bytes,
        files,
    }
}

/// Scan every category and report how much space could be freed.
pub fn scan() -> CleanReport {
    let categories: Vec<CleanCategory> = CATEGORY_IDS.iter().map(|id| scan_category(id)).collect();
    let total_bytes = categories.iter().map(|c| c.bytes).sum();
    let total_files = categories.iter().map(|c| c.files).sum();
    CleanReport {
        categories,
        total_bytes,
        total_files,
    }
}

fn clean_category(id: &str, result: &mut CleanResult) {
    let mut counter = 0usize;
    for root in roots_for(id) {
        if !root.is_dir() {
            continue;
        }
        let mut targets: Vec<(PathBuf, u64)> = Vec::new();
        walk_files(&root, 0, &mut counter, &mut |path, len| {
            if extension_ok(id, path) {
                targets.push((path.to_path_buf(), len));
            }
        });
        for (path, len) in targets {
            match std::fs::remove_file(&path) {
                Ok(()) => {
                    result.freed_bytes += len;
                    result.deleted_files += 1;
                }
                Err(_) => {
                    result.failed_files += 1;
                }
            }
        }
    }
}

/// Delete junk files in the selected categories. Unknown ids are ignored.
pub fn clean(category_ids: &[String]) -> CleanResult {
    let mut result = CleanResult::default();
    for id in CATEGORY_IDS {
        if category_ids.iter().any(|c| c == id) {
            clean_category(id, &mut result);
        }
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unknown_categories_are_ignored() {
        let res = clean(&["not_a_category".to_string()]);
        assert_eq!(res.freed_bytes, 0);
        assert_eq!(res.deleted_files, 0);
    }

    #[test]
    fn scan_returns_all_known_categories() {
        let report = scan();
        assert_eq!(report.categories.len(), CATEGORY_IDS.len());
        for id in CATEGORY_IDS {
            assert!(report.categories.iter().any(|c| c.id == id));
        }
    }
}
