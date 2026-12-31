//! Shared data types for RASTI BOOST.
//!
//! Every type that crosses the Tauri command boundary is serialisable and uses
//! snake_case string enums so the TypeScript side can mirror them 1:1.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

// ---------------------------------------------------------------------------
// Classification
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash, PartialOrd, Ord)]
#[serde(rename_all = "snake_case")]
pub enum ProcessCategory {
    /// Core Windows processes that must never be touched (csrss, lsass, ...).
    EssentialWindows,
    /// Windows services, drivers, service hosts.
    SystemService,
    /// Interactive user-facing desktop applications.
    UserApplication,
    /// Detected or registered games.
    Game,
    /// Known gaming overlays / capture tools.
    Overlay,
    /// Background helper / updater style processes.
    BackgroundApp,
    /// Not recognised - never auto-terminated.
    Unknown,
}

impl ProcessCategory {
    pub fn key(&self) -> &'static str {
        match self {
            Self::EssentialWindows => "essential_windows",
            Self::SystemService => "system_service",
            Self::UserApplication => "user_application",
            Self::Game => "game",
            Self::Overlay => "overlay",
            Self::BackgroundApp => "background_app",
            Self::Unknown => "unknown",
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum ProtectionCategory {
    None,
    WindowsCore,
    Kernel,
    Security,
    Audio,
    Network,
    AntiCheat,
    GameLauncher,
    UserAllowlist,
}

impl ProtectionCategory {
    pub fn key(&self) -> &'static str {
        match self {
            Self::None => "none",
            Self::WindowsCore => "windows_core",
            Self::Kernel => "kernel",
            Self::Security => "security",
            Self::Audio => "audio",
            Self::Network => "network",
            Self::AntiCheat => "anti_cheat",
            Self::GameLauncher => "game_launcher",
            Self::UserAllowlist => "user_allowlist",
        }
    }
}

/// Explains *why* a process is protected and what can still be done with it.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ProtectionInfo {
    pub protected: bool,
    pub category: ProtectionCategory,
    /// Stable i18n key (frontend translates it).
    pub reason_key: String,
    /// Human readable english detail used as fallback / tooltip.
    pub reason_detail: String,
    /// What RASTI BOOST will refuse to do.
    pub limitations: Vec<String>,
    /// Safe things the user can still do.
    pub safe_alternatives: Vec<String>,
}

impl ProtectionInfo {
    pub fn unprotected() -> Self {
        Self {
            protected: false,
            category: ProtectionCategory::None,
            reason_key: "protection.none".into(),
            reason_detail: "No protection rule applies; the process can be managed if the user approves."
                .into(),
            limitations: vec![],
            safe_alternatives: vec!["lower_priority".into(), "graceful_close".into()],
        }
    }
}

// ---------------------------------------------------------------------------
// Priority
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "snake_case")]
pub enum PriorityClass {
    Idle,
    BelowNormal,
    Normal,
    AboveNormal,
    High,
    Realtime,
}

impl PriorityClass {
    pub fn key(&self) -> &'static str {
        match self {
            Self::Idle => "idle",
            Self::BelowNormal => "below_normal",
            Self::Normal => "normal",
            Self::AboveNormal => "above_normal",
            Self::High => "high",
            Self::Realtime => "realtime",
        }
    }

    pub fn from_key(s: &str) -> Option<Self> {
        match s {
            "idle" => Some(Self::Idle),
            "below_normal" => Some(Self::BelowNormal),
            "normal" => Some(Self::Normal),
            "above_normal" => Some(Self::AboveNormal),
            "high" => Some(Self::High),
            "realtime" => Some(Self::Realtime),
            _ => None,
        }
    }

    #[cfg(windows)]
    pub fn to_win32(self) -> u32 {
        match self {
            Self::Idle => 0x0000_0040,         // IDLE_PRIORITY_CLASS
            Self::BelowNormal => 0x0000_4000,  // BELOW_NORMAL_PRIORITY_CLASS
            Self::Normal => 0x0000_0020,       // NORMAL_PRIORITY_CLASS
            Self::AboveNormal => 0x0000_8000,  // ABOVE_NORMAL_PRIORITY_CLASS
            Self::High => 0x0000_0080,         // HIGH_PRIORITY_CLASS
            Self::Realtime => 0x0000_0100,     // REALTIME_PRIORITY_CLASS
        }
    }

    #[cfg(windows)]
    pub fn from_win32(v: u32) -> Option<Self> {
        match v {
            0x0000_0040 => Some(Self::Idle),
            0x0000_4000 => Some(Self::BelowNormal),
            0x0000_0020 => Some(Self::Normal),
            0x0000_8000 => Some(Self::AboveNormal),
            0x0000_0080 => Some(Self::High),
            0x0000_0100 => Some(Self::Realtime),
            _ => None,
        }
    }
}

// ---------------------------------------------------------------------------
// Processes
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessInfo {
    pub pid: u32,
    pub name: String,
    pub exe_path: Option<String>,
    /// Share of total system CPU capacity, 0..100 (already divided by core count).
    pub cpu_usage: f32,
    /// Working set in bytes.
    pub memory_bytes: u64,
    /// Private commit in bytes (from GetProcessMemoryInfo when available).
    pub private_bytes: u64,
    pub disk_read_bytes: u64,
    pub disk_written_bytes: u64,
    pub priority: PriorityClass,
    pub priority_raw: Option<String>,
    pub publisher: Option<String>,
    pub signed: Option<bool>,
    pub category: ProcessCategory,
    pub classification_reason: String,
    pub protection: ProtectionInfo,
    pub optimization_eligible: bool,
    pub status: String,
    pub parent_pid: Option<u32>,
    pub start_time: u64,
    pub threads: u32,
    pub has_window: bool,
    pub is_foreground: bool,
    pub is_game_candidate: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessCounts {
    pub total: usize,
    pub protected: usize,
    pub manageable: usize,
    pub games: usize,
    pub overlays: usize,
    pub by_category: BTreeMap<String, usize>,
}

// ---------------------------------------------------------------------------
// System telemetry
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CpuStats {
    pub usage_percent: f32,
    pub per_core: Vec<f32>,
    pub core_count: usize,
    pub frequency_mhz: u64,
    pub temperature_c: Option<f32>,
    pub temperature_source: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryStats {
    pub total_bytes: u64,
    pub used_bytes: u64,
    pub available_bytes: u64,
    pub percent: f32,
    pub swap_total_bytes: u64,
    pub swap_used_bytes: u64,
    pub commit_used_bytes: u64,
    pub commit_limit_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GpuStats {
    pub name: String,
    pub usage_percent: Option<f32>,
    pub dedicated_bytes: Option<u64>,
    pub memory_total_bytes: Option<u64>,
    pub shared_bytes: Option<u64>,
    pub temperature_c: Option<f32>,
    /// Fan speed in percent (0..100) when the GPU exposes it.
    pub fan_percent: Option<f32>,
    pub clock_mhz: Option<u32>,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiskStats {
    pub read_bytes_per_sec: f64,
    pub write_bytes_per_sec: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetworkStats {
    pub rx_bytes_per_sec: f64,
    pub tx_bytes_per_sec: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemSummary {
    pub hostname: String,
    pub os_name: String,
    pub os_version: String,
    pub uptime_secs: u64,
    pub process_counts: ProcessCounts,
    pub top_cpu: Vec<ProcessBrief>,
    pub top_memory: Vec<ProcessBrief>,
    pub elevated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessBrief {
    pub pid: u32,
    pub name: String,
    pub cpu_usage: f32,
    pub memory_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActiveGame {
    pub game_id: Option<i64>,
    pub name: String,
    pub exe_name: String,
    pub exe_path: Option<String>,
    pub pid: u32,
    pub detected_at: i64,
    pub source: String,
    pub profile_id: Option<i64>,
    pub profile_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionInfo {
    pub id: i64,
    pub game_name: String,
    pub mode: OptimizationMode,
    pub started_at: i64,
    pub actions_applied: usize,
    pub restored_count: usize,
}

// ---------------------------------------------------------------------------
// Optimization
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum OptimizationMode {
    Safe,
    Balanced,
    Advanced,
}

impl OptimizationMode {
    pub fn key(&self) -> &'static str {
        match self {
            Self::Safe => "safe",
            Self::Balanced => "balanced",
            Self::Advanced => "advanced",
        }
    }
    pub fn from_key(s: &str) -> Self {
        match s {
            "safe" => Self::Safe,
            "advanced" => Self::Advanced,
            _ => Self::Balanced,
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ActionKind {
    LowerPriority,
    RaiseGamePriority,
    TerminateProcess,
    CloseOverlay,
    ApplyCpuQuota,
    MonitoringOnly,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlanItem {
    pub pid: u32,
    pub process_name: String,
    pub action: ActionKind,
    pub from: Option<String>,
    pub to: Option<String>,
    pub reason_key: String,
    pub reason_detail: String,
    pub requires_admin: bool,
    pub reversible: bool,
    pub approved: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActionResult {
    pub pid: u32,
    pub process_name: String,
    pub action: ActionKind,
    pub success: bool,
    pub message: String,
    pub change_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChangeRecord {
    pub id: i64,
    pub pid: u32,
    pub process_name: String,
    pub exe_path: Option<String>,
    pub process_start_time: u64,
    pub setting: String,
    pub original_value: String,
    pub new_value: String,
    pub reason: String,
    pub session_id: Option<i64>,
    pub applied_at: i64,
    pub restored_at: Option<i64>,
    pub restore_status: Option<String>,
}

// ---------------------------------------------------------------------------
// Overlays
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OverlayInfo {
    pub id: String,
    pub name: String,
    pub vendor: String,
    pub detected: bool,
    pub process_name: Option<String>,
    pub pid: Option<u32>,
    pub cpu_usage: Option<f32>,
    pub memory_bytes: Option<u64>,
    pub management_supported: bool,
    pub supported_actions: Vec<String>,
    pub unsupported_notes: Vec<String>,
    pub performance_notes_key: String,
    pub settings_uri: Option<String>,
    pub settings_path: Option<String>,
    pub enabled_in_profile: bool,
}

// ---------------------------------------------------------------------------
// Games & profiles
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameEntry {
    pub id: i64,
    pub name: String,
    pub exe_path: String,
    pub exe_name: String,
    pub icon_path: Option<String>,
    pub profile_id: Option<i64>,
    pub profile_name: Option<String>,
    pub created_at: i64,
    pub last_played_at: Option<i64>,
    pub launch_count: i64,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameProfile {
    pub id: i64,
    pub name: String,
    pub mode: OptimizationMode,
    /// Process names the user approved for priority lowering in this profile.
    pub targets: Vec<String>,
    /// Overlay ids that should be handled for this profile.
    pub overlays: Vec<String>,
    pub auto_apply: bool,
    pub is_default: bool,
    pub notes: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NewProfile {
    pub name: String,
    pub mode: OptimizationMode,
    pub targets: Vec<String>,
    pub overlays: Vec<String>,
    pub auto_apply: bool,
    pub notes: String,
}

// ---------------------------------------------------------------------------
// History / reports
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionReport {
    pub id: i64,
    pub game_id: Option<i64>,
    pub game_name: String,
    pub mode: OptimizationMode,
    pub started_at: i64,
    pub ended_at: Option<i64>,
    pub duration_secs: i64,
    pub avg_cpu: f32,
    pub peak_cpu: f32,
    pub avg_ram_percent: f32,
    pub peak_ram_percent: f32,
    pub avg_gpu: Option<f32>,
    pub actions_applied: i64,
    pub restored_count: i64,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogEntry {
    pub id: i64,
    pub ts: i64,
    pub kind: String,
    pub target: String,
    pub detail: String,
    pub result: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BenchmarkSample {
    pub ts: i64,
    pub cpu_percent: f32,
    pub ram_percent: f32,
    pub gpu_percent: Option<f32>,
    pub gpu_mem_bytes: Option<u64>,
    pub fps_avg: Option<f32>,
    pub fps_low_1: Option<f32>,
    pub frame_time_ms: Option<f32>,
    pub background_processes: usize,
    pub background_cpu_percent: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BenchmarkRun {
    pub id: i64,
    pub label: String,
    pub mode: OptimizationMode,
    pub game_name: Option<String>,
    pub started_at: i64,
    pub duration_secs: i64,
    pub sample_count: usize,
    pub avg_cpu: f32,
    pub avg_ram_percent: f32,
    pub avg_gpu: Option<f32>,
    pub fps_avg: Option<f32>,
    pub fps_low_1: Option<f32>,
    pub frame_time_ms: Option<f32>,
    pub background_processes: usize,
    pub notes: String,
    pub reliable: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BenchmarkComparison {
    pub baseline: BenchmarkRun,
    pub candidate: BenchmarkRun,
    pub cpu_delta: f32,
    pub ram_delta: f32,
    pub gpu_delta: Option<f32>,
    pub fps_delta: Option<f32>,
    pub fps_low_delta: Option<f32>,
    pub frame_time_delta: Option<f32>,
    pub verdict_key: String,
    pub explanation: String,
}

// ---------------------------------------------------------------------------
// FPS / OSD
// ---------------------------------------------------------------------------

/// Live frame-rate data from the built-in ETW frame monitor (present events of
/// the game, read passively with no external app or injection). `None` fields
/// mean the metric is not available.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FpsStats {
    pub fps: Option<f32>,
    pub frame_time_ms: Option<f32>,
    pub fps_low_1: Option<f32>,
    pub pid: Option<u32>,
    pub process_name: Option<String>,
    pub source: String,
}

/// Configuration for the in-game OSD overlay window.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct OsdConfig {
    pub enabled: bool,
    /// One of: top_left, top_center, top_right, bottom_left, bottom_right.
    pub position: String,
    pub opacity: f32,
    pub scale: f32,
    pub show_fps: bool,
    pub show_frametime: bool,
    pub show_fps_low: bool,
    pub show_cpu: bool,
    pub show_cpu_clock: bool,
    pub show_gpu: bool,
    /// GPU temperature, fan speed and VRAM usage.
    pub show_gpu_details: bool,
    pub show_ram: bool,
    /// CPU and GPU temperature.
    pub show_temperature: bool,
    pub show_fan: bool,
    pub show_ping: bool,
    pub show_clock: bool,
    pub show_game: bool,
    /// Host used for the latency (ping) row.
    pub ping_host: String,
}

impl Default for OsdConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            position: "top_left".into(),
            opacity: 0.85,
            scale: 1.0,
            show_fps: true,
            show_frametime: true,
            show_fps_low: true,
            show_cpu: true,
            show_cpu_clock: false,
            show_gpu: true,
            show_gpu_details: true,
            show_ram: true,
            show_temperature: true,
            show_fan: true,
            show_ping: true,
            show_clock: true,
            show_game: true,
            ping_host: "8.8.8.8".into(),
        }
    }
}

// ---------------------------------------------------------------------------
// Snapshot
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Snapshot {
    pub ts: i64,
    pub cpu: CpuStats,
    pub memory: MemoryStats,
    pub gpu: Option<GpuStats>,
    pub disk: DiskStats,
    pub network: NetworkStats,
    pub processes: Vec<ProcessInfo>,
    pub summary: SystemSummary,
    pub monitoring: bool,
    pub mode: OptimizationMode,
    pub active_game: Option<ActiveGame>,
    pub session: Option<SessionInfo>,
    pub pending_plan: Vec<PlanItem>,
    pub app_self: Option<ProcessBrief>,
    pub fps: Option<FpsStats>,
    /// Round-trip time in milliseconds for the OSD latency row, when measured.
    pub ping: Option<f32>,
}

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct OverlayPrefs {
    pub manage: bool,
    pub lower_priority: bool,
    pub close_when_gaming: bool,
}

impl Default for OverlayPrefs {
    fn default() -> Self {
        Self {
            manage: true,
            lower_priority: true,
            close_when_gaming: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfig {
    pub language: String,
    pub mode: OptimizationMode,
    pub monitoring_interval_ms: u64,
    pub graph_interval_ms: u64,
    pub cpu_warn_threshold: f32,
    pub ram_warn_threshold: f32,
    pub auto_detect_games: bool,
    pub auto_optimize: bool,
    pub require_approval: bool,
    pub start_minimized: bool,
    pub autostart: bool,
    pub notifications: bool,
    /// Check GitHub for a newer version and offer to install it.
    #[serde(default = "default_true")]
    pub auto_update: bool,
    /// Ask Windows for administrator rights at start (needed for the FPS engine).
    #[serde(default = "default_true")]
    pub auto_elevate: bool,
    /// Process names the user explicitly approved for optimization.
    pub approved_targets: Vec<String>,
    /// Process names the user wants protected permanently.
    pub allowlist: Vec<String>,
    pub overlay_prefs: BTreeMap<String, OverlayPrefs>,
    /// Global Ctrl+Alt+B "Boost Now" hotkey.
    #[serde(default = "default_true")]
    pub hotkey_enabled: bool,
    /// Folder synced by OneDrive / Google Drive / Dropbox for cloud sync.
    #[serde(default)]
    pub sync_dir: Option<String>,
    #[serde(default)]
    pub osd: OsdConfig,
}

fn default_true() -> bool {
    true
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            language: "fa".into(),
            mode: OptimizationMode::Balanced,
            monitoring_interval_ms: 1500,
            graph_interval_ms: 1000,
            cpu_warn_threshold: 85.0,
            ram_warn_threshold: 85.0,
            auto_detect_games: true,
            auto_optimize: false,
            require_approval: true,
            start_minimized: false,
            autostart: false,
            notifications: true,
            auto_update: true,
            auto_elevate: true,
            approved_targets: vec![
                "chrome.exe".into(),
                "msedge.exe".into(),
                "firefox.exe".into(),
                "opera.exe".into(),
                "brave.exe".into(),
                "Telegram.exe".into(),
                "Discord.exe".into(),
                "Spotify.exe".into(),
                "OneDrive.exe".into(),
                "Dropbox.exe".into(),
                "AdobeDesktopService.exe".into(),
                "SearchApp.exe".into(),
            ],
            allowlist: vec![],
            overlay_prefs: BTreeMap::new(),
            hotkey_enabled: true,
            sync_dir: None,
            osd: OsdConfig::default(),
        }
    }
}
