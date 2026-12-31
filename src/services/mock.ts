// Development-only mock used when the UI is opened in a normal browser
// (outside the Tauri shell). It never runs inside the packaged application.
import type {
  AppConfig,
  BenchmarkRun,
  ChangeRecord,
  GameEntry,
  GameProfile,
  HistoryPoint,
  LogEntry,
  OverlayInfo,
  PlanItem,
  ProcessInfo,
  SessionReport,
  Snapshot,
} from "../types";

const now = () => Math.floor(Date.now() / 1000);
let tick = 0;

const procs: Array<Partial<ProcessInfo> & { name: string; pid: number; protected?: boolean }> = [
  { name: "System", pid: 4, category: "essential_windows", protected: true, memory_bytes: 120 << 20 },
  { name: "lsass.exe", pid: 720, category: "essential_windows", protected: true, memory_bytes: 42 << 20 },
  { name: "explorer.exe", pid: 3104, category: "essential_windows", protected: true, memory_bytes: 180 << 20, has_window: true },
  { name: "dwm.exe", pid: 1180, category: "essential_windows", protected: true, memory_bytes: 96 << 20 },
  { name: "svchost.exe", pid: 2216, category: "system_service", protected: true, memory_bytes: 64 << 20 },
  { name: "cs2.exe", pid: 9812, category: "game", memory_bytes: 4_600 << 20, is_game_candidate: true, has_window: true, is_foreground: true, cpu_usage: 62.4 },
  { name: "chrome.exe", pid: 12044, category: "user_application", memory_bytes: 1_240 << 20, cpu_usage: 6.8, has_window: true, optimization_eligible: true },
  { name: "Discord.exe", pid: 8830, category: "user_application", memory_bytes: 420 << 20, cpu_usage: 2.1, has_window: true, optimization_eligible: true },
  { name: "msiafterburner.exe", pid: 6720, category: "overlay", memory_bytes: 92 << 20, cpu_usage: 1.4, optimization_eligible: true },
  { name: "RTSS.exe", pid: 6744, category: "overlay", memory_bytes: 48 << 20, cpu_usage: 0.9, optimization_eligible: true },
  { name: "Telegram.exe", pid: 5150, category: "user_application", memory_bytes: 260 << 20, cpu_usage: 1.2, has_window: true, optimization_eligible: true },
  { name: "OneDrive.exe", pid: 4012, category: "background_app", memory_bytes: 150 << 20, cpu_usage: 3.4, optimization_eligible: true },
  { name: "steamwebhelper.exe", pid: 7788, category: "overlay", memory_bytes: 310 << 20, cpu_usage: 1.1, optimization_eligible: true },
  { name: "SearchIndexer.exe", pid: 2600, category: "system_service", protected: true, memory_bytes: 88 << 20, cpu_usage: 0.6 },
  { name: "audiodg.exe", pid: 1500, category: "system_service", protected: true, memory_bytes: 24 << 20 },
  { name: "unknown_helper.exe", pid: 15500, category: "unknown", memory_bytes: 18 << 20, cpu_usage: 0.2 },
];

function makeProcesses(): ProcessInfo[] {
  tick++;
  return procs.map((p, i) => {
    const jitter = ((tick + i * 7) % 11) / 10;
    const base = p.cpu_usage ?? 0.1;
    const cpu = Math.max(0, +(base * (0.7 + jitter * 0.6)).toFixed(1));
    const protectedInfo = p.protected
      ? {
          protected: true,
          category: p.name === "System" ? "kernel" : "windows_core",
          reason_key: p.name === "System" ? "protection.kernel" : "protection.windows_core",
          reason_detail:
            p.name === "System"
              ? "Kernel and memory-management component. It cannot be managed from user mode."
              : "Core Windows process required for the desktop session.",
          limitations: ["terminate", "change_priority"],
          safe_alternatives: ["none"],
        }
      : {
          protected: false,
          category: "none",
          reason_key: "protection.none",
          reason_detail: "No protection rule applies.",
          limitations: [],
          safe_alternatives: ["lower_priority"],
        };
    return {
      pid: p.pid,
      name: p.name,
      exe_path: p.name.includes(".") ? `C:\\Program Files\\Demo\\${p.name}` : null,
      cpu_usage: cpu,
      memory_bytes: p.memory_bytes ?? 0,
      private_bytes: (p.memory_bytes ?? 0) * 0.8,
      disk_read_bytes: 0,
      disk_written_bytes: 0,
      priority: p.optimization_eligible && i === 6 ? "below_normal" : "normal",
      priority_raw: null,
      publisher: p.name.includes("Microsoft") ? "Microsoft Corporation" : p.protected ? "Microsoft Corporation" : "Demo Publisher",
      signed: true,
      category: p.category ?? "unknown",
      classification_reason: "Mock classification for UI preview.",
      protection: protectedInfo as ProcessInfo["protection"],
      optimization_eligible: !!p.optimization_eligible,
      status: p.has_window ? "Running" : "Background",
      parent_pid: 1,
      start_time: 0,
      threads: 8,
      has_window: !!p.has_window,
      is_foreground: !!p.is_foreground,
      is_game_candidate: !!p.is_game_candidate,
    } as ProcessInfo;
  });
}

let config: AppConfig = {
  language: "fa",
  mode: "balanced",
  monitoring_interval_ms: 1500,
  graph_interval_ms: 1000,
  cpu_warn_threshold: 85,
  ram_warn_threshold: 85,
  auto_detect_games: true,
  auto_optimize: false,
  require_approval: true,
  start_minimized: false,
  autostart: false,
  notifications: true,
  auto_update: true,
  auto_elevate: true,
  approved_targets: ["chrome.exe", "Telegram.exe", "OneDrive.exe", "Discord.exe"],
  allowlist: [],
  overlay_prefs: {},
  hotkey_enabled: true,
  sync_dir: null,
  osd: {
    enabled: true,
    position: "top_left",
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
    ping_host: "8.8.8.8",
  },
};

const profiles: GameProfile[] = [
  {
    id: 1,
    name: "Default Balanced",
    mode: "balanced",
    targets: ["chrome.exe", "Telegram.exe", "OneDrive.exe", "Discord.exe"],
    overlays: ["discord", "xbox_game_bar"],
    auto_apply: true,
    is_default: true,
    notes: "Automatically created on first launch.",
    created_at: now() - 86400,
  },
  {
    id: 2,
    name: "CS2 Competitive",
    mode: "advanced",
    targets: ["chrome.exe", "OneDrive.exe", "Telegram.exe"],
    overlays: ["discord", "xbox_game_bar", "msi_afterburner"],
    auto_apply: true,
    is_default: false,
    notes: "Lower priority for everything except voice chat.",
    created_at: now() - 3600,
  },
];

const games: GameEntry[] = [
  {
    id: 1,
    name: "Counter-Strike 2",
    exe_path: "D:\\SteamLibrary\\steamapps\\common\\Counter-Strike Global Offensive\\game\\bin\\win64\\cs2.exe",
    exe_name: "cs2.exe",
    icon_path: null,
    profile_id: 2,
    profile_name: "CS2 Competitive",
    created_at: now() - 86400,
    last_played_at: now() - 600,
    launch_count: 14,
    source: "manual",
  },
];

const history: HistoryPoint[] = [];

export async function mockInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const delay = 20;
  await new Promise((r) => setTimeout(r, delay));

  switch (cmd) {
    case "get_snapshot": {
      const processes = makeProcesses();
      const cpu = 42 + Math.sin(tick / 5) * 9;
      const ramPct = 61 + Math.sin(tick / 9) * 2;
      const point: HistoryPoint = {
        ts: now(),
        cpu,
        ram: ramPct,
        gpu: 74,
        disk_read: 2_400_000,
        disk_write: 800_000,
        net_rx: 120_000,
        net_tx: 40_000,
      };
      history.push(point);
      if (history.length > 120) history.shift();
      const snap: Snapshot = {
        ts: now(),
        cpu: {
          usage_percent: cpu,
          per_core: [55 + Math.sin(tick / 3) * 8, 48 + Math.cos(tick / 4) * 10, 32 + Math.sin(tick / 6) * 6, 36 + Math.cos(tick / 5) * 7],
          core_count: 4,
          frequency_mhz: 3200,
          temperature_c: 58 + Math.sin(tick / 8) * 3,
          temperature_source: "PDH Thermal Zone Information",
        },
        memory: {
          total_bytes: 16 * 1024 ** 3,
          used_bytes: (16 * 1024 ** 3 * ramPct) / 100,
          available_bytes: 16 * 1024 ** 3 * (1 - ramPct / 100),
          percent: ramPct,
          swap_total_bytes: 4 * 1024 ** 3,
          swap_used_bytes: 512 * 1024 ** 2,
          commit_used_bytes: 11 * 1024 ** 3,
          commit_limit_bytes: 20 * 1024 ** 3,
        },
        gpu: {
          name: "NVIDIA GeForce RTX 3060",
          usage_percent: 74 + Math.sin(tick / 4) * 6,
          dedicated_bytes: 3.2 * 1024 ** 3,
          memory_total_bytes: 12 * 1024 ** 3,
          shared_bytes: 256 * 1024 ** 2,
          temperature_c: 64 + Math.sin(tick / 6) * 3,
          fan_percent: 52 + Math.sin(tick / 5) * 5,
          clock_mhz: 1785,
          source: "NVML (NVIDIA driver sensors)",
        },
        disk: { read_bytes_per_sec: 2_400_000, write_bytes_per_sec: 800_000 },
        network: { rx_bytes_per_sec: 120_000, tx_bytes_per_sec: 40_000 },
        processes,
        summary: {
          hostname: "MEHDI-PC",
          os_name: "Windows 11 Pro",
          os_version: "25H2",
          uptime_secs: 8421 + tick,
          process_counts: {
            total: processes.length,
            protected: processes.filter((p) => p.protection.protected).length,
            manageable: processes.filter((p) => p.optimization_eligible).length,
            games: 1,
            overlays: 3,
            by_category: {},
          },
          top_cpu: processes
            .slice()
            .sort((a, b) => b.cpu_usage - a.cpu_usage)
            .slice(0, 5)
            .map((p) => ({ pid: p.pid, name: p.name, cpu_usage: p.cpu_usage, memory_bytes: p.memory_bytes })),
          top_memory: processes
            .slice()
            .sort((a, b) => b.memory_bytes - a.memory_bytes)
            .slice(0, 5)
            .map((p) => ({ pid: p.pid, name: p.name, cpu_usage: p.cpu_usage, memory_bytes: p.memory_bytes })),
          elevated: false,
        },
        monitoring: true,
        mode: config.mode,
        active_game: {
          game_id: 1,
          name: "Counter-Strike 2",
          exe_name: "cs2.exe",
          exe_path: "D:\\SteamLibrary\\steamapps\\common\\Counter-Strike Global Offensive\\game\\bin\\win64\\cs2.exe",
          pid: 9812,
          detected_at: now() - 420,
          source: "library",
          profile_id: 2,
          profile_name: "CS2 Competitive",
        },
        session: {
          id: 12,
          game_name: "Counter-Strike 2",
          mode: config.mode,
          started_at: now() - 420,
          actions_applied: 3,
          restored_count: 0,
        },
        pending_plan: planItems(),
        app_self: { pid: 20000, name: "RastiBoost.exe", cpu_usage: 0.4, memory_bytes: 62 << 20 },
        fps: {
          fps: 144 - Math.abs(Math.sin(tick / 3)) * 8,
          frame_time_ms: 6.9,
          fps_low_1: 118,
          pid: 9812,
          process_name: "cs2.exe",
          source: "RASTI frame monitor (ETW present events)",
        },
        ping: 24 + Math.abs(Math.sin(tick / 7)) * 8,
      };
      return snap as T;
    }
    case "get_history":
      return history as T;
    case "get_config":
      return config as T;
    case "update_config":
      config = { ...(args?.config as AppConfig) };
      return config as T;
    case "set_monitoring":
      return (args?.on ?? true) as T;
    case "plan_preview":
      return planItems() as T;
    case "apply_plan":
      return ((args?.items as PlanItem[]) ?? []).map((i) => ({
        pid: i.pid,
        process_name: i.process_name,
        action: i.action,
        success: true,
        message: "Priority set to below_normal",
        change_id: 1,
      })) as T;
    case "restore_all":
      return [
        {
          change: {
            id: 1,
            pid: 12044,
            process_name: "chrome.exe",
            exe_path: null,
            process_start_time: 0,
            setting: "priority_class",
            original_value: "normal",
            new_value: "below_normal",
            reason: "session 12",
            session_id: 12,
            applied_at: now() - 300,
            restored_at: null,
            restore_status: null,
          },
          status: "restored",
          detail: "Original setting restored.",
        },
      ] as T;
    case "get_overlays":
      return [
        {
          id: "discord",
          name: "Discord Overlay",
          vendor: "Discord Inc.",
          detected: true,
          process_name: "Discord.exe",
          pid: 8830,
          cpu_usage: 2.1,
          memory_bytes: 420 << 20,
          management_supported: true,
          supported_actions: ["lower_priority", "graceful_close"],
          unsupported_notes: ["Discord does not expose a public API to toggle the in-game overlay; use Discord > Settings > Game Overlay."],
          performance_notes_key: "overlay.notes.discord",
          settings_uri: null,
          settings_path: null,
          enabled_in_profile: true,
        },
        {
          id: "xbox_game_bar",
          name: "Xbox Game Bar",
          vendor: "Microsoft",
          detected: false,
          process_name: null,
          pid: null,
          cpu_usage: null,
          memory_bytes: null,
          management_supported: true,
          supported_actions: ["lower_priority", "graceful_close", "open_settings"],
          unsupported_notes: ["Background capture can be turned off in Windows Settings."],
          performance_notes_key: "overlay.notes.xbox_game_bar",
          settings_uri: "ms-settings:gaming-gamedvr",
          settings_path: null,
          enabled_in_profile: true,
        },
        {
          id: "msi_afterburner",
          name: "MSI Afterburner",
          vendor: "MSI",
          detected: true,
          process_name: "msiafterburner.exe",
          pid: 6720,
          cpu_usage: 1.4,
          memory_bytes: 92 << 20,
          management_supported: true,
          supported_actions: ["lower_priority", "graceful_close"],
          unsupported_notes: ["Closing Afterburner may reset a custom fan curve."],
          performance_notes_key: "overlay.notes.msi_afterburner",
          settings_uri: null,
          settings_path: null,
          enabled_in_profile: true,
        },
        {
          id: "rtss",
          name: "RivaTuner Statistics Server",
          vendor: "Guru3D",
          detected: true,
          process_name: "RTSS.exe",
          pid: 6744,
          cpu_usage: 0.9,
          memory_bytes: 48 << 20,
          management_supported: true,
          supported_actions: ["lower_priority", "graceful_close"],
          unsupported_notes: ["RTSS provides the OSD and frame limiter."],
          performance_notes_key: "overlay.notes.rtss",
          settings_uri: null,
          settings_path: null,
          enabled_in_profile: false,
        },
      ] as T;
    case "get_insights":
      return [
        {
          pid: 12044,
          name: "chrome.exe",
          memory_bytes: 1240 << 20,
          growth_bytes: 180 << 20,
          growth_percent: 17,
          window_secs: 60,
          leak_suspected: true,
          note_key: "ram.note.possible_leak",
        },
        {
          pid: 4012,
          name: "OneDrive.exe",
          memory_bytes: 150 << 20,
          growth_bytes: 4 << 20,
          growth_percent: 2,
          window_secs: 60,
          leak_suspected: false,
          note_key: "ram.note.stable",
        },
      ] as T;
    case "list_games":
      return games as T;
    case "list_profiles":
      return profiles as T;
    case "list_benchmarks":
      return [
        {
          id: 1,
          label: "Normal gameplay",
          mode: "safe",
          game_name: "Counter-Strike 2",
          started_at: now() - 7200,
          duration_secs: 180,
          sample_count: 180,
          avg_cpu: 61.2,
          avg_ram_percent: 66.4,
          avg_gpu: 71.0,
          fps_avg: null,
          fps_low_1: null,
          frame_time_ms: null,
          background_processes: 42,
          notes: "",
          reliable: true,
        },
        {
          id: 2,
          label: "Balanced mode",
          mode: "balanced",
          game_name: "Counter-Strike 2",
          started_at: now() - 3600,
          duration_secs: 180,
          sample_count: 180,
          avg_cpu: 54.8,
          avg_ram_percent: 64.1,
          avg_gpu: 72.4,
          fps_avg: null,
          fps_low_1: null,
          frame_time_ms: null,
          background_processes: 41,
          notes: "",
          reliable: true,
        },
      ] as T;
    case "list_sessions":
      return [
        {
          id: 12,
          game_id: 1,
          game_name: "Counter-Strike 2",
          mode: "balanced",
          started_at: now() - 420,
          ended_at: null,
          duration_secs: 420,
          avg_cpu: 0,
          peak_cpu: 0,
          avg_ram_percent: 0,
          peak_ram_percent: 0,
          avg_gpu: null,
          actions_applied: 3,
          restored_count: 0,
          notes: "",
        },
        {
          id: 11,
          game_id: 1,
          game_name: "Counter-Strike 2",
          mode: "safe",
          started_at: now() - 9000,
          ended_at: now() - 8400,
          duration_secs: 600,
          avg_cpu: 58.4,
          peak_cpu: 77.1,
          avg_ram_percent: 64.0,
          peak_ram_percent: 66.2,
          avg_gpu: 71.5,
          actions_applied: 0,
          restored_count: 0,
          notes: "",
        },
      ] as T;
    case "list_changes":
      return [
        {
          id: 31,
          pid: 12044,
          process_name: "chrome.exe",
          exe_path: null,
          process_start_time: 0,
          setting: "priority_class",
          original_value: "normal",
          new_value: "below_normal",
          reason: "session 12 (plan.reason.background_priority)",
          session_id: 12,
          applied_at: now() - 400,
          restored_at: null,
          restore_status: null,
        },
        {
          id: 30,
          pid: 4012,
          process_name: "OneDrive.exe",
          exe_path: null,
          process_start_time: 0,
          setting: "priority_class",
          original_value: "normal",
          new_value: "below_normal",
          reason: "session 11 (plan.reason.background_priority)",
          session_id: 11,
          applied_at: now() - 8800,
          restored_at: now() - 8400,
          restore_status: "restored",
        },
      ] as T;
    case "list_logs":
      return [
        { id: 5, ts: now() - 400, kind: "session", target: "Counter-Strike 2", detail: "game detected (library), mode=balanced, profile=CS2 Competitive", result: "started" },
        { id: 4, ts: now() - 420, kind: "optimize", target: "chrome.exe", detail: "priority normal -> below_normal", result: "ok" },
        { id: 3, ts: now() - 8800, kind: "session", target: "Counter-Strike 2", detail: "game closed; restored 0 change(s)", result: "ended" },
      ] as T;
    case "get_meta":
      return {
        version: "0.2.1",
        data_dir: "D:\\RastiBoost\\data",
        elevated: true,
        fps_ready: true,
        fps_reason: null,
        gpu_driver_version: "31.0.15.3623",
        gpu_driver_date: "6-21-2024",
        driver_age_days: 540,
        portable: false,
        os: "Windows 11 Pro",
        cpu_name: "Intel(R) Core(TM) i5-6500 CPU @ 3.20GHz",
      } as T;
    case "scan_cleaner":
      return {
        categories: [
          { id: "user_temp", bytes: 420 * 1024 ** 2, files: 312 },
          { id: "windows_temp", bytes: 86 * 1024 ** 2, files: 41 },
          { id: "browser_cache", bytes: 1240 * 1024 ** 2, files: 2604 },
          { id: "crash_dumps", bytes: 0, files: 0 },
          { id: "wer_reports", bytes: 12 * 1024 ** 2, files: 7 },
          { id: "shader_cache", bytes: 310 * 1024 ** 2, files: 940 },
        ],
        total_bytes: 2068 * 1024 ** 2,
        total_files: 3904,
      } as T;
    case "clean_cleaner":
      return { freed_bytes: 1500 * 1024 ** 2, deleted_files: 2800, failed_files: 3 } as T;
    case "boost_now":
      return planItems().map((i) => ({
        pid: i.pid,
        process_name: i.process_name,
        action: i.action,
        success: true,
        message: "Priority set to below_normal",
        change_id: 1,
      })) as T;
    case "export_profile":
      return "D:\\RastiBoost\\profile.rastiprofile.json" as T;
    case "import_profile":
      return { ...profiles[1], id: 99, name: "Imported Profile", is_default: false } as T;
    case "pick_folder":
      return "D:\\OneDrive\\RastiBoost" as T;
    case "cloud_export":
      return { exported: true, profiles: profiles.length, games: games.length, path: "D:\\OneDrive\\RastiBoost\\rasti-boost-sync.json", exported_at: now() } as T;
    case "cloud_import":
      return { exported: false, profiles: 2, games: 1, path: "D:\\OneDrive\\RastiBoost\\rasti-boost-sync.json", exported_at: now() } as T;
    case "open_external":
      return undefined as T;
    case "check_update":
      return {
        available: false,
        current_version: "0.2.1",
        latest_version: "0.2.1",
        notes: "",
        published_at: "",
        release_url: "https://github.com/Mehdi138iimm/Rasti-Boost/releases/latest",
        asset_url: null,
        asset_name: null,
        asset_size: null,
        sums_url: null,
      } as T;
    case "install_update":
      return undefined as T;
    case "relaunch_as_admin":
      return undefined as T;
    case "lower_priority":
      return { pid: args?.pid, process_name: "chrome.exe", action: "lower_priority", success: true, message: "Priority set to below_normal", change_id: 32 } as T;
    case "terminate_process":
      return { pid: args?.pid, process_name: "unknown.exe", action: "terminate_process", success: false, message: "Mock mode: not actually terminating processes.", change_id: null } as T;
    case "compare_benchmarks": {
      const runs = (await mockInvoke<BenchmarkRun[]>("list_benchmarks")) as BenchmarkRun[];
      const base = runs.find((r) => r.id === args?.baselineId) ?? runs[0];
      const cand = runs.find((r) => r.id === args?.candidateId) ?? runs[1];
      return {
        baseline: base,
        candidate: cand,
        cpu_delta: cand.avg_cpu - base.avg_cpu,
        ram_delta: cand.avg_ram_percent - base.avg_ram_percent,
        gpu_delta: null,
        fps_delta: null,
        fps_low_delta: null,
        frame_time_delta: null,
        verdict_key: "bench.verdict.improved_cpu",
        explanation: "Frame data was unavailable, but average CPU load dropped.",
      } as T;
    }
    default:
      return null as T;
  }
}

function planItems(): PlanItem[] {
  return [
    {
      pid: 12044,
      process_name: "chrome.exe",
      action: "lower_priority",
      from: "normal",
      to: "below_normal",
      reason_key: "plan.reason.background_priority",
      reason_detail: "Lower the scheduling priority of chrome.exe so the game's threads win CPU time when they need it. This is a scheduling hint, not a hard CPU limit.",
      requires_admin: false,
      reversible: true,
      approved: true,
    },
    {
      pid: 4012,
      process_name: "OneDrive.exe",
      action: "lower_priority",
      from: "normal",
      to: "below_normal",
      reason_key: "plan.reason.background_priority",
      reason_detail: "Lower the scheduling priority of OneDrive.exe so the game's threads win CPU time when they need it.",
      requires_admin: false,
      reversible: true,
      approved: true,
    },
    {
      pid: 6744,
      process_name: "RTSS.exe",
      action: "lower_priority",
      from: "normal",
      to: "below_normal",
      reason_key: "plan.reason.overlay_priority",
      reason_detail: "Lower the scheduling priority of the overlay helper.",
      requires_admin: false,
      reversible: true,
      approved: true,
    },
  ];
}

export type { ChangeRecord, SessionReport };
