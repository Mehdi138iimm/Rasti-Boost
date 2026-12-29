//! Protected-process intelligence.
//!
//! Decides which processes RASTI BOOST must never modify, why, and what the
//! user can still safely do. All rules are name / path / publisher based and
//! deliberately conservative: when in doubt we protect.

use crate::types::{ProtectionCategory, ProtectionInfo};

fn lower(s: &str) -> String {
    s.to_ascii_lowercase()
}

/// Core Windows user-mode processes required for the session to stay alive.
const WINDOWS_CORE: &[&str] = &[
    "smss.exe",
    "csrss.exe",
    "wininit.exe",
    "winlogon.exe",
    "services.exe",
    "lsass.exe",
    "lsaiso.exe",
    "svchost.exe",
    "dwm.exe",
    "explorer.exe",
    "fontdrvhost.exe",
    "sihost.exe",
    "taskhostw.exe",
    "taskhost.exe",
    "ctfmon.exe",
    "spoolsv.exe",
    "conhost.exe",
    "dllhost.exe",
    "rundll32.exe",
    "sppsvc.exe",
    "wlanext.exe",
    "wmiprvse.exe",
    "wudfhost.exe",
    "searchindexer.exe",
    "searchprotocolhost.exe",
    "searchfilterhost.exe",
    "startmenuexperiencehost.exe",
    "shellexperiencehost.exe",
    "applicationframehost.exe",
    "textinputhost.exe",
    "runtimebroker.exe",
    "lockapp.exe",
    "useroauthservice.exe",
    "systemsettings.exe",
    "smartscreen.exe",
    "securityhealthsystray.exe",
    "securityhealthservice.exe",
    "msmpeng.exe",
    "nissrv.exe",
    "mpdefendercoreservice.exe",
    "sgrmbroker.exe",
    "msseces.exe",
    "trustedinstaller.exe",
    "tiworker.exe",
    "wuauclt.exe",
    "usoclient.exe",
    "backgroundtaskhost.exe",
    "compattelrunner.exe",
    "mscorsvw.exe",
    "ngentask.exe",
    "dashost.exe",
    "wermgr.exe",
    "werfault.exe",
    "audiodg.exe",
    "spoolss.exe",
    "printisolationhost.exe",
    "licensevalidation.exe",
    "clipsvc.exe",
    "widgets.exe",
    "widgetservice.exe",
    "phoneexperiencehost.exe",
    "crossdeviceresume.exe",
];

const KERNEL: &[&str] = &[
    "system",
    "system idle process",
    "registry",
    "memory compression",
    "secure system",
    "idle",
    "interrupts",
];

const SECURITY: &[&str] = &[
    "msmpeng.exe",
    "nissrv.exe",
    "mpdefendercoreservice.exe",
    "securityhealthservice.exe",
    "securityhealthsystray.exe",
    "sgrmbroker.exe",
    "smartscreen.exe",
    "senseir.exe",
    "sensecncproxy.exe",
    "mssense.exe",
    "wsc_proxy.exe",
    "avp.exe",
    "ekrn.exe",
    "egui.exe",
    "avastsvc.exe",
    "avastui.exe",
    "avgui.exe",
    "bdagent.exe",
    "vsserv.exe",
    "kavfs.exe",
    "mbamservice.exe",
    "mbamtray.exe",
    "nortonsecurity.exe",
];

const AUDIO: &[&str] = &[
    "audiodg.exe",
    "audiosrv.exe",
    "rtkauduservice64.exe",
    "ravcpl64.exe",
    "rtkngui64.exe",
    "nahimicservice.exe",
    "nahimicvc3.exe",
    "nahimicmsi.exe",
    "dtsapo4service.exe",
    "wavesysservice.exe",
    "steelseriesgg.exe",
];

const NETWORK: &[&str] = &[
    "dnscache.exe",
    "dhcp.exe",
    "nsi.exe",
    "netprofm.exe",
    "nlasvc.exe",
    "netman.exe",
    "netlogon.exe",
    "wlansvc.exe",
    "wlanapi.exe",
    "mpssvc.exe",
    "bfe.exe",
    "pcasvc.exe",
    "dusmsvc.exe",
    "lmhosts.exe",
    "rasman.exe",
    "sstpsvc.exe",
    "ikeext.exe",
    "policyagent.exe",
    "vpnagent.exe",
    "hiddify.exe",
    "clash.exe",
    "clash-meta.exe",
    "clash verge.exe",
    "nekoray.exe",
    "v2ray.exe",
    "xray.exe",
    "sing-box.exe",
    "openvpnserv.exe",
    "wireguard.exe",
];

const ANTI_CHEAT: &[&str] = &[
    "easyanticheat.exe",
    "easyanticheat_eos.exe",
    "eac_launcher.exe",
    "start_protected_game.exe",
    "beservice.exe",
    "beservice_x64.exe",
    "battleye.exe",
    "battleye service.exe",
    "vgc.exe",
    "vgtray.exe",
    "riot vanguard.exe",
    "pnkbstra.exe",
    "pnkbstrb.exe",
    "pnkbstrk.exe",
    "faceitclient.exe",
    "faceit.exe",
    "faceit_ac.exe",
    "eseadriver2.exe",
    "sguard64.exe",
    "sguardsvc64.exe",
    "nprotect.exe",
    "gameguard.des",
    "xigncode3.exe",
    "ace-base.exe",
    "anticheatexpert.exe",
    "mhyprot2.exe",
    "mhyprotectservice.exe",
    "eaanticheat.exe",
    "eaacservice.exe",
    "equ8.exe",
    "hyperion.exe",
    "faultline.exe",
    "scarlet.exe",
];

const GAME_LAUNCHERS: &[&str] = &[
    "steam.exe",
    "steamservice.exe",
    "epicgameslauncher.exe",
    "epicwebhelper.exe",
    "battle.net.exe",
    "agent.exe",
    "galaxyclientservice.exe",
    "galaxyclient.exe",
    "origin.exe",
    "eadesktop.exe",
    "eabackgroundservice.exe",
    "ealauncher.exe",
    "riotclientservices.exe",
    "riotclientcrashhandler.exe",
    "ubisoftconnect.exe",
    "upc.exe",
    "ubisoftgamelauncher.exe",
    "goggalaxy.exe",
    "bethesdanetlauncher.exe",
    "playnite.desktopapp.exe",
    "paradoxlauncher.exe",
    "rockstargameslauncher.exe",
    "socialclubhelper.exe",
    "amazon games.exe",
    "itch.exe",
    "heroic.exe",
    "legendary.exe",
    "lutris.exe",
    "wegame.exe",
];

const WIN_DIR_MARKERS: &[&str] = &[r"\windows\system32\", r"\windows\syswow64\", r"\windows\winsxs\"];

fn info(
    category: ProtectionCategory,
    reason_key: &str,
    reason_detail: &str,
    limitations: &[&str],
    alternatives: &[&str],
) -> ProtectionInfo {
    ProtectionInfo {
        protected: true,
        category,
        reason_key: reason_key.to_string(),
        reason_detail: reason_detail.to_string(),
        limitations: limitations.iter().map(|s| s.to_string()).collect(),
        safe_alternatives: alternatives.iter().map(|s| s.to_string()).collect(),
    }
}

fn in_list(list: &[&str], name: &str) -> bool {
    list.iter().any(|x| *x == name)
}

fn path_is_windows_component(exe_path: &str) -> bool {
    let p = lower(exe_path);
    WIN_DIR_MARKERS.iter().any(|m| p.contains(m))
}

fn publisher_is_microsoft(publisher: Option<&str>) -> bool {
    match publisher {
        Some(p) => {
            let l = lower(p);
            l.contains("microsoft")
        }
        None => false,
    }
}

/// Evaluate protection rules for a process.
///
/// * `allowlist` - user defined permanent allowlist (process names).
pub fn evaluate(
    name: &str,
    exe_path: Option<&str>,
    publisher: Option<&str>,
    allowlist: &[String],
) -> ProtectionInfo {
    let n = lower(name);
    let n = n.trim();

    if allowlist.iter().any(|a| lower(a) == n) {
        return info(
            ProtectionCategory::UserAllowlist,
            "protection.user_allowlist",
            "This process is on your personal allowlist, so RASTI BOOST never touches it.",
            &["terminate", "change_priority", "cpu_quota"],
            &["remove_from_allowlist"],
        );
    }

    if in_list(KERNEL, n) {
        return info(
            ProtectionCategory::Kernel,
            "protection.kernel",
            "Kernel and memory-management component. It cannot be managed from user mode and must not be touched.",
            &["terminate", "change_priority", "cpu_quota", "suspend"],
            &["none"],
        );
    }

    if in_list(ANTI_CHEAT, n) {
        return info(
            ProtectionCategory::AntiCheat,
            "protection.anti_cheat",
            "Anti-cheat component. Interfering with it can break a game or trigger a ban.",
            &["terminate", "change_priority", "suspend", "inject"],
            &["none"],
        );
    }

    if in_list(SECURITY, n) {
        return info(
            ProtectionCategory::Security,
            "protection.security",
            "Security software. Disabling or starving it would put the system at risk.",
            &["terminate", "change_priority", "suspend", "disable"],
            &["none"],
        );
    }

    if in_list(AUDIO, n) {
        return info(
            ProtectionCategory::Audio,
            "protection.audio",
            "Audio engine / driver helper. Changing it can cause crackling, dropouts or loss of game sound.",
            &["terminate", "change_priority", "suspend"],
            &["none"],
        );
    }

    if in_list(NETWORK, n) {
        return info(
            ProtectionCategory::Network,
            "protection.network",
            "Network-critical component. Starving it increases ping and packet loss in online games.",
            &["terminate", "change_priority", "suspend"],
            &["none"],
        );
    }

    if in_list(GAME_LAUNCHERS, n) {
        return info(
            ProtectionCategory::GameLauncher,
            "protection.game_launcher",
            "Game launcher / store client. Closing it while gaming can break DRM, cloud saves or the game itself.",
            &["terminate", "change_priority", "suspend"],
            &["none"],
        );
    }

    if in_list(WINDOWS_CORE, n) {
        return info(
            ProtectionCategory::WindowsCore,
            "protection.windows_core",
            "Core Windows process required for the desktop session, input, printing or updates.",
            &["terminate", "change_priority", "suspend"],
            &["none"],
        );
    }

    // Path + publisher heuristics: anything living inside the Windows directory
    // and published by Microsoft is treated as a system component.
    if let Some(p) = exe_path {
        if path_is_windows_component(p) && (publisher_is_microsoft(publisher) || publisher.is_none()) {
            return info(
                ProtectionCategory::WindowsCore,
                "protection.windows_component",
                "Executable lives inside the Windows system directory, so it is treated as a system component.",
                &["terminate", "change_priority", "suspend"],
                &["none"],
            );
        }
    }

    ProtectionInfo::unprotected()
}

/// True when the process name looks like an anti-cheat component (used by the
/// game detector to decide whether a game is running).
pub fn is_anti_cheat(name: &str) -> bool {
    in_list(ANTI_CHEAT, &lower(name))
}

pub fn is_system_critical_name(name: &str) -> bool {
    let n = lower(name);
    in_list(WINDOWS_CORE, &n) || in_list(KERNEL, &n) || in_list(SECURITY, &n)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn kernel_processes_are_protected() {
        for name in ["System", "Registry", "Memory Compression", "System Idle Process"] {
            let p = evaluate(name, None, None, &[]);
            assert!(p.protected, "{name} must be protected");
            assert_eq!(p.category, ProtectionCategory::Kernel);
        }
    }

    #[test]
    fn lsass_and_csrss_are_protected() {
        let p = evaluate("lsass.exe", Some(r"C:\Windows\System32\lsass.exe"), Some("Microsoft Corporation"), &[]);
        assert!(p.protected);
        assert_eq!(p.category, ProtectionCategory::WindowsCore);
    }

    #[test]
    fn anticheat_is_protected() {
        let p = evaluate("EasyAntiCheat.exe", None, None, &[]);
        assert!(p.protected);
        assert_eq!(p.category, ProtectionCategory::AntiCheat);
    }

    #[test]
    fn user_allowlist_wins() {
        let allow = vec!["MyTool.exe".to_string()];
        let p = evaluate("mytool.exe", None, None, &allow);
        assert!(p.protected);
        assert_eq!(p.category, ProtectionCategory::UserAllowlist);
    }

    #[test]
    fn normal_app_is_not_protected() {
        let p = evaluate("Discord.exe", Some(r"D:\Apps\Discord\Discord.exe"), Some("Discord Inc."), &[]);
        assert!(!p.protected);
    }

    #[test]
    fn system32_exe_is_protected() {
        let p = evaluate("notepad.exe", Some(r"C:\Windows\System32\notepad.exe"), Some("Microsoft Corporation"), &[]);
        assert!(p.protected);
    }
}
