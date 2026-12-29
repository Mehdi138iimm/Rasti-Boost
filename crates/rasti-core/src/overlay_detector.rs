//! Gaming overlay detection.
//!
//! Honest about capabilities: there is **no** universal Windows API to toggle a
//! third-party overlay on or off. RASTI BOOST therefore only detects the
//! overlay's processes, reports their cost, can lower their CPU priority and -
//! with explicit permission - close the helper process gracefully. Anything
//! that requires the vendor's own UI is exposed as a shortcut to the vendor's
//! settings page and documented as unsupported for automation.

use crate::types::{OverlayInfo, OverlayPrefs};
use std::collections::BTreeMap;

pub struct OverlayDef {
    pub id: &'static str,
    pub name: &'static str,
    pub vendor: &'static str,
    pub processes: &'static [&'static str],
    pub supported_actions: &'static [&'static str],
    pub unsupported_notes: &'static [&'static str],
    pub performance_notes_key: &'static str,
    pub settings_uri: Option<&'static str>,
    pub settings_path: Option<&'static str>,
}

pub const OVERLAYS: &[OverlayDef] = &[
    OverlayDef {
        id: "discord",
        name: "Discord Overlay",
        vendor: "Discord Inc.",
        processes: &["discord.exe"],
        supported_actions: &["lower_priority", "graceful_close"],
        unsupported_notes: &[
            "Discord does not expose a public API to toggle the in-game overlay; use Discord > Settings > Game Overlay.",
            "Closing Discord disconnects voice chat - RASTI BOOST only closes it when you explicitly ask.",
        ],
        performance_notes_key: "overlay.notes.discord",
        settings_uri: None,
        settings_path: None,
    },
    OverlayDef {
        id: "steam",
        name: "Steam Overlay",
        vendor: "Valve",
        processes: &["gameoverlayui.exe", "steamwebhelper.exe"],
        supported_actions: &["lower_priority"],
        unsupported_notes: &[
            "The Steam overlay is injected inside the game process (GameOverlayRenderer64.dll); it cannot be disabled from outside.",
            "RASTI BOOST never touches steam.exe or injects into games.",
        ],
        performance_notes_key: "overlay.notes.steam",
        settings_uri: None,
        settings_path: None,
    },
    OverlayDef {
        id: "xbox_game_bar",
        name: "Xbox Game Bar",
        vendor: "Microsoft",
        processes: &["gamebar.exe", "xboxgamebarwidgets.exe", "gamebarftserver.exe", "gamebarpresencewriter.exe"],
        supported_actions: &["lower_priority", "graceful_close", "open_settings"],
        unsupported_notes: &[
            "Background capture can be turned off in Windows Settings; RASTI BOOST opens the page for you instead of editing the registry.",
        ],
        performance_notes_key: "overlay.notes.xbox_game_bar",
        settings_uri: Some("ms-settings:gaming-gamedvr"),
        settings_path: None,
    },
    OverlayDef {
        id: "nvidia",
        name: "NVIDIA Overlay / GeForce Experience",
        vendor: "NVIDIA",
        processes: &["nvidia share.exe", "nvidia overlay.exe", "nvsphelper64.exe", "nvidia app.exe"],
        supported_actions: &["lower_priority", "graceful_close"],
        unsupported_notes: &[
            "Instant Replay and overlay hotkeys are controlled by NVIDIA software only.",
            "Disabling the overlay from outside is not supported; use Alt+Z > Settings > HUD Layout.",
        ],
        performance_notes_key: "overlay.notes.nvidia",
        settings_uri: None,
        settings_path: None,
    },
    OverlayDef {
        id: "amd",
        name: "AMD Software Overlay",
        vendor: "AMD",
        processes: &["amdrsserv.exe", "radeonsoftware.exe", "amdow.exe", "amdrssrcext.exe"],
        supported_actions: &["lower_priority", "graceful_close"],
        unsupported_notes: &[
            "Radeon overlay toggles are vendor-internal; use Alt+R > Performance > Overlay.",
        ],
        performance_notes_key: "overlay.notes.amd",
        settings_uri: None,
        settings_path: None,
    },
    OverlayDef {
        id: "msi_afterburner",
        name: "MSI Afterburner",
        vendor: "MSI",
        processes: &["msiafterburner.exe"],
        supported_actions: &["lower_priority", "graceful_close"],
        unsupported_notes: &[
            "Closing Afterburner may reset a custom fan curve or overclock profile - close it only if you know your settings are saved.",
        ],
        performance_notes_key: "overlay.notes.msi_afterburner",
        settings_uri: None,
        settings_path: None,
    },
    OverlayDef {
        id: "rtss",
        name: "RivaTuner Statistics Server",
        vendor: "Guru3D",
        processes: &["rtss.exe", "rtsshooksloader64.exe", "rtsshlp64.exe"],
        supported_actions: &["lower_priority", "graceful_close"],
        unsupported_notes: &[
            "RTSS provides the on-screen display for Afterburner and frame limiters for many games; closing it removes the OSD and any frame cap.",
        ],
        performance_notes_key: "overlay.notes.rtss",
        settings_uri: None,
        settings_path: None,
    },
    OverlayDef {
        id: "obs",
        name: "OBS Studio",
        vendor: "OBS Project",
        processes: &["obs64.exe", "obs32.exe"],
        supported_actions: &["lower_priority", "graceful_close"],
        unsupported_notes: &[
            "Recording and streaming sessions are controlled inside OBS; closing it stops an active capture.",
        ],
        performance_notes_key: "overlay.notes.obs",
        settings_uri: None,
        settings_path: None,
    },
    OverlayDef {
        id: "overwolf",
        name: "Overwolf",
        vendor: "Overwolf",
        processes: &["overwolf.exe", "overwolfbrowsersubprocess.exe"],
        supported_actions: &["lower_priority", "graceful_close"],
        unsupported_notes: &[
            "Overwolf apps are managed inside Overwolf itself.",
        ],
        performance_notes_key: "overlay.notes.overwolf",
        settings_uri: None,
        settings_path: None,
    },
    OverlayDef {
        id: "teamspeak_overlay",
        name: "TeamSpeak Overlay",
        vendor: "TeamSpeak Systems",
        processes: &["ts3overlay.exe", "teamspeak3.exe"],
        supported_actions: &["lower_priority", "graceful_close"],
        unsupported_notes: &[
            "The overlay is rendered through its own helper; closing it removes the in-game voice widget.",
        ],
        performance_notes_key: "overlay.notes.teamspeak_overlay",
        settings_uri: None,
        settings_path: None,
    },
];

pub fn registry() -> &'static [OverlayDef] {
    OVERLAYS
}

pub fn by_id(id: &str) -> Option<&'static OverlayDef> {
    OVERLAYS.iter().find(|o| o.id == id)
}

/// All process names that belong to any known overlay (used by the classifier).
pub fn all_overlay_process_names() -> Vec<String> {
    OVERLAYS
        .iter()
        .flat_map(|o| o.processes.iter().map(|p| p.to_string()))
        .collect()
}

/// Detect which overlays are currently running.
pub fn detect(
    running: &[(u32, String, f32, u64)],
    prefs: &BTreeMap<String, OverlayPrefs>,
) -> Vec<OverlayInfo> {
    OVERLAYS
        .iter()
        .map(|def| {
            let found = running.iter().find(|(_, name, _, _)| {
                let n = name.to_ascii_lowercase();
                def.processes.iter().any(|p| *p == n)
            });
            let pref = prefs.get(def.id).cloned().unwrap_or_default();
            OverlayInfo {
                id: def.id.to_string(),
                name: def.name.to_string(),
                vendor: def.vendor.to_string(),
                detected: found.is_some(),
                process_name: found.map(|(_, n, _, _)| n.clone()),
                pid: found.map(|(p, _, _, _)| *p),
                cpu_usage: found.map(|(_, _, c, _)| *c),
                memory_bytes: found.map(|(_, _, _, m)| *m),
                management_supported: true,
                supported_actions: def.supported_actions.iter().map(|s| s.to_string()).collect(),
                unsupported_notes: def.unsupported_notes.iter().map(|s| s.to_string()).collect(),
                performance_notes_key: def.performance_notes_key.to_string(),
                settings_uri: def.settings_uri.map(|s| s.to_string()),
                settings_path: def.settings_path.map(|s| s.to_string()),
                enabled_in_profile: pref.manage,
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_running_overlay() {
        let running = vec![(1234, "msiafterburner.exe".to_string(), 1.5, 80_000_000)];
        let list = detect(&running, &BTreeMap::new());
        let msi = list.iter().find(|o| o.id == "msi_afterburner").unwrap();
        assert!(msi.detected);
        assert_eq!(msi.pid, Some(1234));
        let rtss = list.iter().find(|o| o.id == "rtss").unwrap();
        assert!(!rtss.detected);
    }

    #[test]
    fn every_overlay_has_unique_id() {
        let mut ids: Vec<&str> = OVERLAYS.iter().map(|o| o.id).collect();
        ids.sort();
        let len = ids.len();
        ids.dedup();
        assert_eq!(ids.len(), len);
    }
}
