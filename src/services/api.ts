import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  ActionResult,
  AppConfig,
  BenchmarkComparison,
  BenchmarkRun,
  BenchmarkSample,
  BoostResult,
  ChangeRecord,
  CleanReport,
  CleanResult,
  GameEntry,
  GameProfile,
  GameSessionEvent,
  HistoryPoint,
  LogEntry,
  MemoryInsight,
  MetaInfo,
  NewProfile,
  OverlayInfo,
  PlanItem,
  RestoreResult,
  SessionReport,
  Snapshot,
  SyncSummary,
  UpdateInfo,
} from "../types";
import { mockInvoke } from "./mock";

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri()) {
    // Development-only fallback so the UI can be reviewed in a normal browser.
    return mockInvoke<T>(cmd, args);
  }
  return invoke<T>(cmd, args);
}

export const api = {
  // snapshot / monitoring
  getSnapshot: () => call<Snapshot | null>("get_snapshot"),
  setMonitoring: (on: boolean) => call<boolean>("set_monitoring", { on }),
  getHistory: () => call<HistoryPoint[]>("get_history"),

  // config
  getConfig: () => call<AppConfig>("get_config"),
  updateConfig: (config: AppConfig) => call<AppConfig>("update_config", { config }),

  // optimisation
  planPreview: () => call<PlanItem[]>("plan_preview"),
  applyPlan: (items: PlanItem[]) => call<ActionResult[]>("apply_plan", { items }),
  restoreAll: () => call<RestoreResult[]>("restore_all"),
  lowerPriority: (pid: number) => call<ActionResult>("lower_priority", { pid }),
  terminateProcess: (pid: number) => call<ActionResult>("terminate_process", { pid }),

  // overlays / insights
  getOverlays: () => call<OverlayInfo[]>("get_overlays"),
  getInsights: () => call<MemoryInsight[]>("get_insights"),
  openOverlaySettings: (overlayId: string) => call<void>("open_overlay_settings", { overlayId }),

  // games
  listGames: () => call<GameEntry[]>("list_games"),
  addGame: (name: string, exePath: string, profileId: number | null) =>
    call<GameEntry>("add_game", { name, exePath, profileId }),
  updateGame: (game: GameEntry) => call<void>("update_game", { game }),
  deleteGame: (id: number) => call<void>("delete_game", { id }),
  pickExecutable: () => call<string | null>("pick_executable"),

  // profiles
  listProfiles: () => call<GameProfile[]>("list_profiles"),
  createProfile: (profile: NewProfile) => call<GameProfile>("create_profile", { profile }),
  updateProfile: (profile: GameProfile) => call<void>("update_profile", { profile }),
  setDefaultProfile: (id: number) => call<void>("set_default_profile", { id }),
  deleteProfile: (id: number) => call<void>("delete_profile", { id }),

  // history
  listSessions: (limit = 50) => call<SessionReport[]>("list_sessions", { limit }),
  listChanges: (limit = 100) => call<ChangeRecord[]>("list_changes", { limit }),
  listLogs: (limit = 200) => call<LogEntry[]>("list_logs", { limit }),

  // benchmarks
  startBenchmark: (label: string, gameName: string | null) =>
    call<void>("start_benchmark", { label, gameName }),
  stopBenchmark: (notes: string) => call<BenchmarkRun>("stop_benchmark", { notes }),
  isBenchmarking: () => call<boolean>("is_benchmarking"),
  listBenchmarks: (limit = 50) => call<BenchmarkRun[]>("list_benchmarks", { limit }),
  benchmarkSamples: (runId: number) => call<BenchmarkSample[]>("benchmark_samples", { runId }),
  deleteBenchmark: (id: number) => call<void>("delete_benchmark", { id }),
  compareBenchmarks: (baselineId: number, candidateId: number) =>
    call<BenchmarkComparison>("compare_benchmarks", { baselineId, candidateId }),

  // boost hotkey / cleaner / sharing / sync
  boostNow: () => call<ActionResult[]>("boost_now"),
  scanCleaner: () => call<CleanReport>("scan_cleaner"),
  cleanCleaner: (categories: string[]) => call<CleanResult>("clean_cleaner", { categories }),
  exportProfile: (id: number) => call<string | null>("export_profile", { id }),
  importProfile: () => call<GameProfile | null>("import_profile"),
  pickFolder: () => call<string | null>("pick_folder"),
  cloudExport: (dir: string) => call<SyncSummary>("cloud_export", { dir }),
  cloudImport: (dir: string) => call<SyncSummary>("cloud_import", { dir }),
  openExternal: (url: string) => call<void>("open_external", { url }),

  // auto-update
  checkUpdate: () => call<UpdateInfo>("check_update"),
  installUpdate: (info: UpdateInfo) => call<void>("install_update", { info }),

  // elevation (FPS engine)
  relaunchAsAdmin: () => call<void>("relaunch_as_admin"),

  // meta
  getMeta: () => call<MetaInfo>("get_meta"),
  quitApp: () => call<void>("quit_app"),
  hideWindow: () => call<void>("hide_window"),
};

export async function onSnapshot(cb: (s: Snapshot) => void): Promise<UnlistenFn> {
  if (!isTauri()) return () => {};
  return listen<Snapshot>("snapshot", (e) => cb(e.payload));
}

export async function onGameEvent(cb: (e: GameSessionEvent) => void): Promise<UnlistenFn> {
  if (!isTauri()) return () => {};
  return listen<GameSessionEvent>("game-event", (e) => cb(e.payload));
}

export async function onConfig(cb: (c: AppConfig) => void): Promise<UnlistenFn> {
  if (!isTauri()) return () => {};
  return listen<AppConfig>("config", (e) => cb(e.payload));
}

export async function onBoostNow(cb: (e: BoostResult) => void): Promise<UnlistenFn> {
  if (!isTauri()) return () => {};
  return listen<BoostResult>("boost-now", (e) => cb(e.payload));
}
