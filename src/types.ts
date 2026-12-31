// Mirrors crates/rasti-core/src/types.rs (snake_case everywhere).

export type ProcessCategory =
  | "essential_windows"
  | "system_service"
  | "user_application"
  | "game"
  | "overlay"
  | "background_app"
  | "unknown";

export type ProtectionCategory =
  | "none"
  | "windows_core"
  | "kernel"
  | "security"
  | "audio"
  | "network"
  | "anti_cheat"
  | "game_launcher"
  | "user_allowlist";

export type PriorityClass = "idle" | "below_normal" | "normal" | "above_normal" | "high" | "realtime";

export interface ProtectionInfo {
  protected: boolean;
  category: ProtectionCategory;
  reason_key: string;
  reason_detail: string;
  limitations: string[];
  safe_alternatives: string[];
}

export interface ProcessInfo {
  pid: number;
  name: string;
  exe_path: string | null;
  cpu_usage: number;
  memory_bytes: number;
  private_bytes: number;
  disk_read_bytes: number;
  disk_written_bytes: number;
  priority: PriorityClass;
  priority_raw: string | null;
  publisher: string | null;
  signed: boolean | null;
  category: ProcessCategory;
  classification_reason: string;
  protection: ProtectionInfo;
  optimization_eligible: boolean;
  status: string;
  parent_pid: number | null;
  start_time: number;
  threads: number;
  has_window: boolean;
  is_foreground: boolean;
  is_game_candidate: boolean;
}

export interface ProcessCounts {
  total: number;
  protected: number;
  manageable: number;
  games: number;
  overlays: number;
  by_category: Record<string, number>;
}

export interface CpuStats {
  usage_percent: number;
  per_core: number[];
  core_count: number;
  frequency_mhz: number;
  temperature_c: number | null;
  temperature_source: string | null;
}

export interface MemoryStats {
  total_bytes: number;
  used_bytes: number;
  available_bytes: number;
  percent: number;
  swap_total_bytes: number;
  swap_used_bytes: number;
  commit_used_bytes: number;
  commit_limit_bytes: number;
}

export interface GpuStats {
  name: string;
  usage_percent: number | null;
  dedicated_bytes: number | null;
  memory_total_bytes: number | null;
  shared_bytes: number | null;
  temperature_c: number | null;
  fan_percent: number | null;
  clock_mhz: number | null;
  source: string;
}

export interface DiskStats {
  read_bytes_per_sec: number;
  write_bytes_per_sec: number;
}

export interface NetworkStats {
  rx_bytes_per_sec: number;
  tx_bytes_per_sec: number;
}

export interface ProcessBrief {
  pid: number;
  name: string;
  cpu_usage: number;
  memory_bytes: number;
}

export interface SystemSummary {
  hostname: string;
  os_name: string;
  os_version: string;
  uptime_secs: number;
  process_counts: ProcessCounts;
  top_cpu: ProcessBrief[];
  top_memory: ProcessBrief[];
  elevated: boolean;
}

export interface ActiveGame {
  game_id: number | null;
  name: string;
  exe_name: string;
  exe_path: string | null;
  pid: number;
  detected_at: number;
  source: string;
  profile_id: number | null;
  profile_name: string | null;
}

export interface SessionInfo {
  id: number;
  game_name: string;
  mode: OptimizationMode;
  started_at: number;
  actions_applied: number;
  restored_count: number;
}

export type OptimizationMode = "safe" | "balanced" | "advanced";

export type ActionKind =
  | "lower_priority"
  | "raise_game_priority"
  | "terminate_process"
  | "close_overlay"
  | "apply_cpu_quota"
  | "monitoring_only";

export interface PlanItem {
  pid: number;
  process_name: string;
  action: ActionKind;
  from: string | null;
  to: string | null;
  reason_key: string;
  reason_detail: string;
  requires_admin: boolean;
  reversible: boolean;
  approved: boolean;
}

export interface ActionResult {
  pid: number;
  process_name: string;
  action: ActionKind;
  success: boolean;
  message: string;
  change_id: number | null;
}

export interface ChangeRecord {
  id: number;
  pid: number;
  process_name: string;
  exe_path: string | null;
  process_start_time: number;
  setting: string;
  original_value: string;
  new_value: string;
  reason: string;
  session_id: number | null;
  applied_at: number;
  restored_at: number | null;
  restore_status: string | null;
}

export interface OverlayInfo {
  id: string;
  name: string;
  vendor: string;
  detected: boolean;
  process_name: string | null;
  pid: number | null;
  cpu_usage: number | null;
  memory_bytes: number | null;
  management_supported: boolean;
  supported_actions: string[];
  unsupported_notes: string[];
  performance_notes_key: string;
  settings_uri: string | null;
  settings_path: string | null;
  enabled_in_profile: boolean;
}

export interface GameEntry {
  id: number;
  name: string;
  exe_path: string;
  exe_name: string;
  icon_path: string | null;
  profile_id: number | null;
  profile_name: string | null;
  created_at: number;
  last_played_at: number | null;
  launch_count: number;
  source: string;
}

export interface GameProfile {
  id: number;
  name: string;
  mode: OptimizationMode;
  targets: string[];
  overlays: string[];
  auto_apply: boolean;
  is_default: boolean;
  notes: string;
  created_at: number;
}

export interface NewProfile {
  name: string;
  mode: OptimizationMode;
  targets: string[];
  overlays: string[];
  auto_apply: boolean;
  notes: string;
}

export interface SessionReport {
  id: number;
  game_id: number | null;
  game_name: string;
  mode: OptimizationMode;
  started_at: number;
  ended_at: number | null;
  duration_secs: number;
  avg_cpu: number;
  peak_cpu: number;
  avg_ram_percent: number;
  peak_ram_percent: number;
  avg_gpu: number | null;
  actions_applied: number;
  restored_count: number;
  notes: string;
}

export interface LogEntry {
  id: number;
  ts: number;
  kind: string;
  target: string;
  detail: string;
  result: string;
}

export interface BenchmarkSample {
  ts: number;
  cpu_percent: number;
  ram_percent: number;
  gpu_percent: number | null;
  gpu_mem_bytes: number | null;
  fps_avg: number | null;
  fps_low_1: number | null;
  frame_time_ms: number | null;
  background_processes: number;
  background_cpu_percent: number;
}

export interface BenchmarkRun {
  id: number;
  label: string;
  mode: OptimizationMode;
  game_name: string | null;
  started_at: number;
  duration_secs: number;
  sample_count: number;
  avg_cpu: number;
  avg_ram_percent: number;
  avg_gpu: number | null;
  fps_avg: number | null;
  fps_low_1: number | null;
  frame_time_ms: number | null;
  background_processes: number;
  notes: string;
  reliable: boolean;
}

export interface BenchmarkComparison {
  baseline: BenchmarkRun;
  candidate: BenchmarkRun;
  cpu_delta: number;
  ram_delta: number;
  gpu_delta: number | null;
  fps_delta: number | null;
  fps_low_delta: number | null;
  frame_time_delta: number | null;
  verdict_key: string;
  explanation: string;
}

export interface FpsStats {
  fps: number | null;
  frame_time_ms: number | null;
  fps_low_1: number | null;
  pid: number | null;
  process_name: string | null;
  source: string;
}

export interface OsdConfig {
  enabled: boolean;
  position: "top_left" | "top_center" | "top_right" | "bottom_left" | "bottom_right";
  opacity: number;
  scale: number;
  show_fps: boolean;
  show_frametime: boolean;
  show_fps_low: boolean;
  show_cpu: boolean;
  show_cpu_clock: boolean;
  show_gpu: boolean;
  show_gpu_details: boolean;
  show_ram: boolean;
  show_temperature: boolean;
  show_fan: boolean;
  show_ping: boolean;
  show_clock: boolean;
  show_game: boolean;
  ping_host: string;
}

export interface Snapshot {
  ts: number;
  cpu: CpuStats;
  memory: MemoryStats;
  gpu: GpuStats | null;
  disk: DiskStats;
  network: NetworkStats;
  processes: ProcessInfo[];
  summary: SystemSummary;
  monitoring: boolean;
  mode: OptimizationMode;
  active_game: ActiveGame | null;
  session: SessionInfo | null;
  pending_plan: PlanItem[];
  app_self: ProcessBrief | null;
  fps: FpsStats | null;
  ping: number | null;
}

export interface OverlayPrefs {
  manage: boolean;
  lower_priority: boolean;
  close_when_gaming: boolean;
}

export interface AppConfig {
  language: string;
  mode: OptimizationMode;
  monitoring_interval_ms: number;
  graph_interval_ms: number;
  cpu_warn_threshold: number;
  ram_warn_threshold: number;
  auto_detect_games: boolean;
  auto_optimize: boolean;
  require_approval: boolean;
  start_minimized: boolean;
  autostart: boolean;
  notifications: boolean;
  auto_update: boolean;
  auto_elevate: boolean;
  approved_targets: string[];
  allowlist: string[];
  overlay_prefs: Record<string, OverlayPrefs>;
  hotkey_enabled: boolean;
  sync_dir: string | null;
  osd: OsdConfig;
}

export interface HistoryPoint {
  ts: number;
  cpu: number;
  ram: number;
  gpu: number | null;
  disk_read: number;
  disk_write: number;
  net_rx: number;
  net_tx: number;
}

export interface MemoryInsight {
  pid: number;
  name: string;
  memory_bytes: number;
  growth_bytes: number;
  growth_percent: number;
  window_secs: number;
  leak_suspected: boolean;
  note_key: string;
}

export interface RestoreResult {
  change: ChangeRecord;
  status: string;
  detail: string;
}

export interface GameSessionEvent {
  kind: string;
  game_name: string;
  message: string;
}

export interface MetaInfo {
  version: string;
  data_dir: string;
  elevated: boolean;
  fps_ready: boolean;
  fps_reason: string | null;
  gpu_driver_version: string | null;
  gpu_driver_date: string | null;
  driver_age_days: number | null;
  portable: boolean;
  os: string;
  cpu_name: string;
}

export interface CleanCategory {
  id: string;
  bytes: number;
  files: number;
}

export interface CleanReport {
  categories: CleanCategory[];
  total_bytes: number;
  total_files: number;
}

export interface CleanResult {
  freed_bytes: number;
  deleted_files: number;
  failed_files: number;
}

export interface SyncSummary {
  exported: boolean;
  profiles: number;
  games: number;
  path: string;
  exported_at: number;
}

export interface BoostResult {
  applied: number;
  total: number;
}

export interface UpdateInfo {
  available: boolean;
  current_version: string;
  latest_version: string;
  notes: string;
  published_at: string;
  release_url: string;
  asset_url: string | null;
  asset_name: string | null;
  asset_size: number | null;
  sums_url: string | null;
}

export type PageKey =
  | "dashboard"
  | "processes"
  | "cpu"
  | "ram"
  | "overlays"
  | "games"
  | "profiles"
  | "benchmark"
  | "osd"
  | "cleaner"
  | "tips"
  | "history"
  | "settings";
