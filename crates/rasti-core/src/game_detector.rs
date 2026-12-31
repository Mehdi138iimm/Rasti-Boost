//! Automatic game detection.
//!
//! A process is treated as a game when at least one of these holds:
//! 1. its executable name is registered in the user's game library,
//! 2. its executable name is in the built-in known-games table,
//! 3. it runs from a recognised game installation directory and owns a window
//!    or is in the foreground.
//!
//! The detector never relies on a hardcoded list alone - anything can be added
//! to the library manually from the UI.

use crate::process_classifier::{is_known_game_name, is_known_user_app};
use crate::types::{GameEntry, ProcessCategory, ProcessInfo};

fn looks_like_game_dir(path: &str) -> bool {
    let lp = path.to_ascii_lowercase();
    lp.contains(r"\steamapps\common\")
        || lp.contains(r"\steamapps\workshop\")
        || lp.contains(r"\epic games\")
        || lp.contains(r"\xboxgames\")
        || lp.contains(r"\gog games\")
        || lp.contains(r"\gog galaxy\games\")
        || lp.contains(r"\riot games\")
        || lp.contains(r"\battle.net\")
        || lp.contains(r"\ubisoft game launcher\games\")
        || lp.contains(r"\ea games\")
        || lp.contains(r"\origin games\")
}

/// Directories that never hold a retail game executable installed by the user.
fn is_system_or_app_dir(path: &str) -> bool {
    let lp = path.to_ascii_lowercase();
    lp.contains(r"\windows\")
        || lp.contains(r"\appdata\")
        || lp.contains(r"\program files\common files\")
        || lp.contains(r"\program files (x86)\common files\")
        || lp.contains(r"\programdata\")
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GameCandidate {
    pub game_id: Option<i64>,
    pub name: String,
    pub exe_name: String,
    pub exe_path: Option<String>,
    pub pid: u32,
    pub source: String,
    pub is_foreground: bool,
}

fn prettify(exe_name: &str) -> String {
    let stem = exe_name
        .rsplit_once('.')
        .map(|(s, _)| s)
        .unwrap_or(exe_name);
    let cleaned = stem.replace(['_', '-'], " ");
    let mut out = String::with_capacity(cleaned.len());
    let mut upper_next = true;
    for ch in cleaned.chars() {
        if upper_next {
            out.extend(ch.to_uppercase());
            upper_next = false;
        } else {
            out.push(ch);
        }
        if ch == ' ' {
            upper_next = true;
        }
    }
    out
}

/// Return every running game candidate, most relevant first (foreground wins).
pub fn detect_running_games(processes: &[ProcessInfo], registered: &[GameEntry]) -> Vec<GameCandidate> {
    let mut out: Vec<GameCandidate> = Vec::new();

    // Map of pid -> process so we can look up parents (launcher -> real game).
    let by_pid: std::collections::HashMap<u32, &ProcessInfo> = processes.iter().map(|p| (p.pid, p)).collect();

    for p in processes {
        if p.protection.protected {
            continue;
        }

        // 1. Registered in the library: match by executable name or full path.
        if let Some(g) = registered.iter().find(|g| {
            g.exe_name.eq_ignore_ascii_case(&p.name)
                || p.exe_path
                    .as_deref()
                    .map(|path| path.eq_ignore_ascii_case(&g.exe_path))
                    .unwrap_or(false)
        }) {
            out.push(GameCandidate {
                game_id: Some(g.id),
                name: g.name.clone(),
                exe_name: p.name.clone(),
                exe_path: p.exe_path.clone().or_else(|| Some(g.exe_path.clone())),
                pid: p.pid,
                source: "library".into(),
                is_foreground: p.is_foreground,
            });
            continue;
        }

        // 2. A child of a registered game/launcher: users often add the
        //    launcher executable, while the real game runs as its child.
        if let Some(parent_pid) = p.parent_pid {
            if let Some(parent) = by_pid.get(&parent_pid) {
                if let Some(g) = registered.iter().find(|g| g.exe_name.eq_ignore_ascii_case(&parent.name)) {
                    out.push(GameCandidate {
                        game_id: Some(g.id),
                        name: g.name.clone(),
                        exe_name: p.name.clone(),
                        exe_path: p.exe_path.clone(),
                        pid: p.pid,
                        source: "launcher_child".into(),
                        is_foreground: p.is_foreground,
                    });
                    continue;
                }
            }
        }

        // 3. Known game title or classified as a game.
        if p.category == ProcessCategory::Game || is_known_game_name(&p.name) {
            out.push(GameCandidate {
                game_id: None,
                name: prettify(&p.name),
                exe_name: p.name.clone(),
                exe_path: p.exe_path.clone(),
                pid: p.pid,
                source: "auto".into(),
                is_foreground: p.is_foreground,
            });
            continue;
        }

        // 4. Heuristic: a foreground windowed process that is either inside a
        //    game directory or is an unknown heavy app (real games with custom
        //    install folders and unusual exe names).
        if p.is_foreground && p.has_window && p.category != ProcessCategory::EssentialWindows {
            if let Some(path) = &p.exe_path {
                let from_game_dir = looks_like_game_dir(path);
                let heavy_unknown = p.category == ProcessCategory::Unknown
                    && !is_known_user_app(&p.name)
                    && !is_system_or_app_dir(path)
                    && (p.cpu_usage >= 3.0 || p.memory_bytes >= 600 * 1024 * 1024);
                if from_game_dir || heavy_unknown {
                    out.push(GameCandidate {
                        game_id: None,
                        name: prettify(&p.name),
                        exe_name: p.name.clone(),
                        exe_path: Some(path.clone()),
                        pid: p.pid,
                        source: "heuristic".into(),
                        is_foreground: true,
                    });
                }
            }
        }
    }

    // Foreground first, then library entries, then alphabetical.
    out.sort_by(|a, b| {
        b.is_foreground
            .cmp(&a.is_foreground)
            .then_with(|| (a.source != "library").cmp(&(b.source != "library")))
            .then_with(|| a.name.cmp(&b.name))
    });
    out
}

/// Pick the single game that should be considered "active".
pub fn pick_active(candidates: &[GameCandidate]) -> Option<GameCandidate> {
    candidates.first().cloned()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::types::{PriorityClass, ProtectionInfo};

    fn proc(name: &str, pid: u32, cat: ProcessCategory, fg: bool, path: Option<&str>) -> ProcessInfo {
        ProcessInfo {
            pid,
            name: name.into(),
            exe_path: path.map(|s| s.to_string()),
            cpu_usage: 10.0,
            memory_bytes: 1 << 30,
            private_bytes: 0,
            disk_read_bytes: 0,
            disk_written_bytes: 0,
            priority: PriorityClass::Normal,
            priority_raw: None,
            publisher: None,
            signed: None,
            category: cat,
            classification_reason: String::new(),
            protection: ProtectionInfo::unprotected(),
            optimization_eligible: false,
            status: "Run".into(),
            parent_pid: None,
            start_time: 0,
            threads: 1,
            has_window: fg,
            is_foreground: fg,
            is_game_candidate: cat == ProcessCategory::Game,
        }
    }

    #[test]
    fn known_game_is_detected() {
        let procs = vec![proc("cs2.exe", 10, ProcessCategory::Game, true, None)];
        let found = detect_running_games(&procs, &[]);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].exe_name, "cs2.exe");
        assert_eq!(found[0].source, "auto");
    }

    #[test]
    fn library_entry_wins() {
        let procs = vec![proc("mygame.exe", 11, ProcessCategory::Game, false, None)];
        let reg = vec![GameEntry {
            id: 7,
            name: "My Game".into(),
            exe_path: r"D:\Games\mygame.exe".into(),
            exe_name: "mygame.exe".into(),
            icon_path: None,
            profile_id: None,
            profile_name: None,
            created_at: 0,
            last_played_at: None,
            launch_count: 0,
            source: "manual".into(),
        }];
        let found = detect_running_games(&procs, &reg);
        assert_eq!(found[0].game_id, Some(7));
        assert_eq!(found[0].name, "My Game");
        assert_eq!(found[0].source, "library");
    }

    #[test]
    fn protected_process_is_ignored() {
        let mut p = proc("steam.exe", 12, ProcessCategory::Game, true, None);
        p.protection.protected = true;
        let found = detect_running_games(&[p], &[]);
        assert!(found.is_empty());
    }

    #[test]
    fn prettify_works() {
        assert_eq!(prettify("cs2.exe"), "Cs2");
        assert_eq!(prettify("my_game.exe"), "My Game");
    }
}
