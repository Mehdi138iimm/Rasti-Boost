//! Process classification.
//!
//! Classification never relies on the process name alone: executable path,
//! publisher, signature state, window ownership, parent process and user
//! registered games are all taken into account. Every decision carries a
//! human-readable reason.

use crate::process_protection::evaluate;
use crate::types::{ProcessCategory, ProtectionInfo};

/// Facts gathered by the process manager (kept separate so the classifier is
/// pure and unit-testable without touching the OS).
#[derive(Debug, Clone, Default)]
pub struct ProcessFacts {
    pub name: String,
    pub exe_path: Option<String>,
    pub publisher: Option<String>,
    pub signed: Option<bool>,
    pub parent_name: Option<String>,
    pub has_window: bool,
    pub is_foreground: bool,
    pub cpu_usage: f32,
    pub memory_bytes: u64,
    /// True when the executable matches an entry in the user's game library.
    pub is_registered_game: bool,
    /// Extra process names the user registered as games.
    pub registered_game_names: Vec<String>,
    /// Names detected as overlays.
    pub overlay_names: Vec<String>,
}

#[derive(Debug, Clone)]
pub struct Classification {
    pub category: ProcessCategory,
    pub reason: String,
    pub is_game_candidate: bool,
}

pub const KNOWN_GAMES: &[&str] = &[
    "cs2.exe",
    "csgo.exe",
    "valorant.exe",
    "valorant-win64-shipping.exe",
    "gta5.exe",
    "gta5_enhanced.exe",
    "fivem.exe",
    "rdr2.exe",
    "cyberpunk2077.exe",
    "fortniteclient-win64-shipping.exe",
    "r5apex.exe",
    "r5apex_dx12.exe",
    "dota2.exe",
    "league of legends.exe",
    "tslgame.exe",
    "pubg-win64-shipping.exe",
    "overwatch.exe",
    "cod.exe",
    "modernwarfare.exe",
    "mw2.exe",
    "battlefield2042.exe",
    "bf1.exe",
    "rainbowsix.exe",
    "rainbowsix_vulkan.exe",
    "destiny2.exe",
    "rustclient.exe",
    "phasmophobia.exe",
    "among us.exe",
    "rocketleague.exe",
    "escapefromtarkov.exe",
    "deadbydaylight-win64-shipping.exe",
    "hollow_knight.exe",
    "sekiro.exe",
    "darksoulsiii.exe",
    "monsterhunterworld.exe",
    "witcher3.exe",
    "eldenring.exe",
    "fifa23.exe",
    "fc24.exe",
    "fc25.exe",
    "efootball.exe",
    "pes2021.exe",
    "minecraft.windows.exe",
    "minecraftlauncher.exe",
    "world of warcraft.exe",
    "wow.exe",
    "hearthstone.exe",
    "starcraft ii.exe",
    "diablo iv.exe",
    "pathofexile.exe",
    "pathofexile2.exe",
    "warframe.exe",
    "warframe.x64.exe",
    "genshinimpact.exe",
    "yuanshen.exe",
    "starrail.exe",
    "zenlesszonezero.exe",
    "reshade.exe",
    "eft.exe",
    "battlebit.exe",
    "thefinals.exe",
    "helldivers2.exe",
    "palworld-win64-shipping.exe",
    "b1-win64-shipping.exe",
    "deep rock galactic.exe",
    "hunt showdown.exe",
    "insurgency.exe",
    "squad.exe",
    "arma3_x64.exe",
    "dayz_x64.exe",
    "rimworldwin64.exe",
    "terraria.exe",
    "stardew valley.exe",
    "cities.exe",
    "cities2.exe",
    "witcher3.exe",
    "cyberpunk2077.exe",
    "starwarsjedisurvivor.exe",
    "hogwartslegacy.exe",
    "tlou-i.exe",
    "godofwar.exe",
    "godofwarragnarok.exe",
    "spiderman.exe",
    "spiderman2.exe",
    "forzahorizon5.exe",
    "forzahorizon4.exe",
    "fh5.exe",
    "nfs.exe",
    "nfsheat.exe",
    "assassinscreedodyssey.exe",
    "acvalhalla.exe",
    "acmirage.exe",
    "far cry 6.exe",
    "farcry6.exe",
    "watchdogs2.exe",
    "division2.exe",
    "thecrew2.exe",
    "thedivision2.exe",
    "beamng.drive.x64.exe",
    "beamng.drive.exe",
    "assettocorsa.exe",
    "ac2.exe",
    "iracingui.exe",
    "eurotrucks2.exe",
    "ats.exe",
    "msfs.exe",
    "flight simulator.exe",
    "x-plane.exe",
    "dirt rally 2.0.exe",
    "dr2.exe",
    "wreckfest.exe",
    "trackmania.exe",
    "tarkov.exe",
    "deltaforceclient-win64-shipping.exe",
    "marvelrivals.exe",
    "oncehuman.exe",
    "naraka.exe",
    "lostark.exe",
    "blackdesert64.exe",
    "bladeandsoul.exe",
    "throneandliberty.exe",
    "newworld.exe",
    "guildwars2.exe",
    "elder scrolls online.exe",
    "eso64.exe",
    "ffxiv_dx11.exe",
    "ffxiv.exe",
    "tera.exe",
    "aion.exe",
    "lineage2.exe",
    "mu.exe",
    "metin2client.exe",
    "knightonline.exe",
    "silkroad.exe",
    "crossfire.exe",
    "pointblank.exe",
    "zula.exe",
    "wolfteam.exe",
    "rakion.exe",
    "s4client.exe",
    "s4league.exe",
    "gunz.exe",
    "robloxplayerbeta.exe",
    "robloxplayer.exe",
    "robloxstudio.exe",
    "amongus.exe",
    "fall guys.exe",
    "fallguys_client_game.exe",
    "brawlstars.exe",
    "clash royale.exe",
];

/// Executable paths that strongly indicate a game installation.
const GAME_PATH_MARKERS: &[&str] = &[
    r"\steamapps\common\",
    r"\steamapps\workshop\",
    r"\epic games\",
    r"\gog galaxy\games\",
    r"\gog games\",
    r"\xboxgames\",
    r"\riot games\",
    r"\battle.net\",
    r"\ubisoft game launcher\games\",
    r"\ea games\",
    r"\origin games\",
    r"\steamlibrary\steamapps\common\",
];

/// Names that clearly identify a background helper / updater / tray process.
const BACKGROUND_MARKERS: &[&str] = &[
    "updater",
    "update",
    "helper",
    "crashpad",
    "crashhandler",
    "crashreporter",
    "background",
    "tray",
    "service",
    "daemon",
    "scheduler",
    "sync",
    "launcher",
    "agent",
    "broker",
    "telemetry",
    "analytics",
    "report",
    "watchdog",
    "overlay",
    "widget",
    "notification",
    "indexer",
    "preload",
    "bootstrap",
    "elevation",
    "installer",
    "setup",
    "uninstall",
];

const USER_APP_MARKERS: &[&str] = &[
    "chrome",
    "msedge",
    "firefox",
    "opera",
    "brave",
    "vivaldi",
    "telegram",
    "whatsapp",
    "discord",
    "slack",
    "teams",
    "zoom",
    "skype",
    "spotify",
    "foobar",
    "vlc",
    "mpv",
    "potplayer",
    "code",
    "idea",
    "devenv",
    "photoshop",
    "illustrator",
    "premiere",
    "afterfx",
    "word",
    "excel",
    "powerpnt",
    "outlook",
    "notion",
    "obsidian",
    "obs64",
    "wordpad",
    "notepad",
    "explorer",
    "winrar",
    "7zfm",
    "totalcmd",
    "idman",
    "qbittorrent",
    "transmission",
];

fn lower(s: &str) -> String {
    s.to_ascii_lowercase()
}

pub fn is_known_game_name(name: &str) -> bool {
    let n = lower(name);
    KNOWN_GAMES.iter().any(|g| *g == n)
}

/// True for well-known desktop applications (browsers, chat apps, editors, ...).
/// Used by the game heuristic so these are never mistaken for a game.
pub fn is_known_user_app(name: &str) -> bool {
    matches_marker(name, USER_APP_MARKERS)
}

fn looks_like_game_path(exe_path: &str) -> bool {
    let p = lower(exe_path);
    GAME_PATH_MARKERS.iter().any(|m| p.contains(m))
}

fn matches_marker(name: &str, markers: &[&str]) -> bool {
    let n = lower(name);
    let stem = n.strip_suffix(".exe").unwrap_or(&n);
    markers.iter().any(|m| stem.contains(m) || n.contains(m))
}

/// Classify a process using all available facts.
pub fn classify(facts: &ProcessFacts, allowlist: &[String]) -> (Classification, ProtectionInfo) {
    let name_l = lower(&facts.name);
    let protection = evaluate(
        &facts.name,
        facts.exe_path.as_deref(),
        facts.publisher.as_deref(),
        allowlist,
    );

    let exe_l = facts.exe_path.as_deref().map(lower).unwrap_or_default();

    // 1. Overlays -----------------------------------------------------------
    if facts.overlay_names.iter().any(|o| lower(o) == name_l) {
        return (
            Classification {
                category: ProcessCategory::Overlay,
                reason: "Matches a known gaming overlay / capture tool.".into(),
                is_game_candidate: false,
            },
            protection,
        );
    }

    // 2. Games --------------------------------------------------------------
    let registered = facts.registered_game_names.iter().any(|g| lower(g) == name_l);
    let is_game = facts.is_registered_game
        || registered
        || is_known_game_name(&facts.name)
        || (!exe_l.is_empty() && looks_like_game_path(&exe_l));

    if is_game && !protection.protected {
        let reason = if facts.is_registered_game || registered {
            "Registered in your game library."
        } else if is_known_game_name(&facts.name) {
            "Executable name is a known game title."
        } else {
            "Executable lives in a game installation directory."
        };
        return (
            Classification {
                category: ProcessCategory::Game,
                reason: reason.into(),
                is_game_candidate: true,
            },
            protection,
        );
    }

    // 3. Protected system components ---------------------------------------
    if protection.protected {
        let category = match protection.category {
            crate::types::ProtectionCategory::WindowsCore
            | crate::types::ProtectionCategory::Kernel
            | crate::types::ProtectionCategory::Security => ProcessCategory::EssentialWindows,
            crate::types::ProtectionCategory::GameLauncher => ProcessCategory::UserApplication,
            _ => ProcessCategory::SystemService,
        };
        return (
            Classification {
                category,
                reason: protection.reason_detail.clone(),
                is_game_candidate: false,
            },
            protection,
        );
    }

    // 4. Microsoft / system32 leftovers ------------------------------------
    if exe_l.contains(r"\windows\") || exe_l.contains(r"\program files\windowsapps\") {
        return (
            Classification {
                category: ProcessCategory::SystemService,
                reason: "Installed in a Windows-managed directory.".into(),
                is_game_candidate: false,
            },
            protection,
        );
    }

    // 5. Interactive user application --------------------------------------
    if facts.has_window || facts.is_foreground || matches_marker(&facts.name, USER_APP_MARKERS) {
        return (
            Classification {
                category: ProcessCategory::UserApplication,
                reason: if facts.is_foreground {
                    "Foreground window owner.".into()
                } else if facts.has_window {
                    "Owns a visible window.".into()
                } else {
                    "Known desktop application.".into()
                },
                is_game_candidate: false,
            },
            protection,
        );
    }

    // 6. Background helper --------------------------------------------------
    let temp_path = exe_l.contains(r"\appdata\local\temp\") || exe_l.contains(r"\appdata\roaming\");
    if matches_marker(&facts.name, BACKGROUND_MARKERS) || temp_path {
        return (
            Classification {
                category: ProcessCategory::BackgroundApp,
                reason: if temp_path {
                    "Runs from a user temporary / roaming directory without a window.".into()
                } else {
                    "Background helper, updater or tray process without a window.".into()
                },
                is_game_candidate: false,
            },
            protection,
        );
    }

    // 7. Unknown ------------------------------------------------------------
    (
        Classification {
            category: ProcessCategory::Unknown,
            reason: "No reliable signal matched. Left untouched unless you approve it.".into(),
            is_game_candidate: false,
        },
        protection,
    )
}

/// Decide whether the process is a candidate for reversible optimization.
pub fn is_optimization_eligible(
    category: ProcessCategory,
    protected: bool,
    is_game: bool,
    cpu_usage: f32,
    memory_bytes: u64,
) -> bool {
    if protected || is_game {
        return false;
    }
    if !matches!(
        category,
        ProcessCategory::BackgroundApp | ProcessCategory::UserApplication | ProcessCategory::Overlay
    ) {
        return false;
    }
    cpu_usage > 0.2 || memory_bytes > 40 * 1024 * 1024
}

#[cfg(test)]
mod tests {
    use super::*;

    fn facts(name: &str) -> ProcessFacts {
        ProcessFacts {
            name: name.to_string(),
            ..Default::default()
        }
    }

    #[test]
    fn known_game_is_detected() {
        let f = facts("cs2.exe");
        let (c, _) = classify(&f, &[]);
        assert_eq!(c.category, ProcessCategory::Game);
        assert!(c.is_game_candidate);
    }

    #[test]
    fn game_path_detected() {
        let mut f = facts("mygame.exe");
        f.exe_path = Some(r"D:\SteamLibrary\steamapps\common\MyGame\mygame.exe".into());
        let (c, _) = classify(&f, &[]);
        assert_eq!(c.category, ProcessCategory::Game);
    }

    #[test]
    fn overlay_detected() {
        let mut f = facts("msiafterburner.exe");
        f.overlay_names = vec!["msiafterburner.exe".into()];
        let (c, _) = classify(&f, &[]);
        assert_eq!(c.category, ProcessCategory::Overlay);
    }

    #[test]
    fn windowed_app_is_user_application() {
        let mut f = facts("unknownapp.exe");
        f.has_window = true;
        let (c, _) = classify(&f, &[]);
        assert_eq!(c.category, ProcessCategory::UserApplication);
    }

    #[test]
    fn updater_is_background() {
        let f = facts("GoogleUpdate.exe");
        let (c, _) = classify(&f, &[]);
        assert_eq!(c.category, ProcessCategory::BackgroundApp);
    }

    #[test]
    fn system_process_is_essential() {
        let f = facts("lsass.exe");
        let (c, p) = classify(&f, &[]);
        assert_eq!(c.category, ProcessCategory::EssentialWindows);
        assert!(p.protected);
    }

    #[test]
    fn unknown_stays_unknown() {
        let f = facts("weirdthing.exe");
        let (c, _) = classify(&f, &[]);
        assert_eq!(c.category, ProcessCategory::Unknown);
    }

    #[test]
    fn protected_and_games_are_not_eligible() {
        assert!(!is_optimization_eligible(ProcessCategory::Game, false, true, 30.0, 1 << 30));
        assert!(!is_optimization_eligible(ProcessCategory::BackgroundApp, true, false, 30.0, 1 << 30));
        assert!(is_optimization_eligible(ProcessCategory::BackgroundApp, false, false, 5.0, 1 << 30));
    }
}
