//! RASTI BOOST - Tauri shell.
//!
//! This crate is a thin, validating shell around `rasti-core`. Every command
//! below validates its arguments, delegates to the engine and returns typed
//! data. No system-management logic lives here.

use rasti_core::engine::{Engine, HistoryPoint, RestoreResult};
use rasti_core::types::*;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;

mod tray;

pub struct AppState {
    pub engine: Arc<Engine>,
}

pub struct LoopFlag(pub Arc<AtomicBool>);

type Res<T> = Result<T, String>;

// ---------------------------------------------------------------------------
// Snapshot & monitoring
// ---------------------------------------------------------------------------

#[tauri::command]
fn get_snapshot(state: State<'_, AppState>) -> Option<Snapshot> {
    state.engine.cached_snapshot()
}

#[tauri::command]
fn set_monitoring(state: State<'_, AppState>, on: bool) -> bool {
    state.engine.set_monitoring(on)
}

#[tauri::command]
fn get_history(state: State<'_, AppState>) -> Vec<HistoryPoint> {
    state.engine.history()
}

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

#[tauri::command]
fn get_config(state: State<'_, AppState>) -> AppConfig {
    state.engine.config()
}

#[tauri::command]
fn update_config(state: State<'_, AppState>, config: AppConfig) -> Res<AppConfig> {
    state.engine.update_config(config)
}

// ---------------------------------------------------------------------------
// Optimisation
// ---------------------------------------------------------------------------

#[tauri::command]
fn plan_preview(state: State<'_, AppState>) -> Vec<PlanItem> {
    state.engine.plan_preview()
}

#[tauri::command]
fn apply_plan(state: State<'_, AppState>, items: Vec<PlanItem>) -> Vec<ActionResult> {
    state.engine.apply_plan(items)
}

#[tauri::command]
fn restore_all(state: State<'_, AppState>) -> Vec<RestoreResult> {
    state.engine.restore_all()
}

#[tauri::command]
fn lower_priority(state: State<'_, AppState>, pid: u32) -> ActionResult {
    state.engine.lower_priority(pid)
}

#[tauri::command]
fn terminate_process(state: State<'_, AppState>, pid: u32) -> ActionResult {
    state.engine.terminate(pid)
}

// ---------------------------------------------------------------------------
// Overlays / insights
// ---------------------------------------------------------------------------

#[tauri::command]
fn get_overlays(state: State<'_, AppState>) -> Vec<OverlayInfo> {
    state.engine.overlays()
}

#[tauri::command]
fn get_insights(state: State<'_, AppState>) -> Vec<serde_json::Value> {
    state
        .engine
        .insights()
        .into_iter()
        .map(|i| {
            serde_json::json!({
                "pid": i.pid,
                "name": i.name,
                "memory_bytes": i.memory_bytes,
                "growth_bytes": i.growth_bytes,
                "growth_percent": i.growth_percent,
                "window_secs": i.window_secs,
                "leak_suspected": i.leak_suspected,
                "note_key": i.note_key,
            })
        })
        .collect()
}

#[tauri::command]
fn open_overlay_settings(app: AppHandle, overlay_id: String) -> Res<()> {
    let def = rasti_core::overlay_detector::by_id(&overlay_id).ok_or_else(|| "Unknown overlay".to_string())?;
    if let Some(uri) = def.settings_uri {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", uri])
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    if let Some(path) = def.settings_path {
        std::process::Command::new(path).spawn().map_err(|e| e.to_string())?;
        return Ok(());
    }
    // No universal settings page: open the overlay's own executable folder when known.
    let _ = app;
    Err("This overlay has no public settings page; configure it from the application itself.".into())
}

// ---------------------------------------------------------------------------
// Game library
// ---------------------------------------------------------------------------

#[tauri::command]
fn list_games(state: State<'_, AppState>) -> Vec<GameEntry> {
    state.engine.games()
}

#[tauri::command]
fn add_game(state: State<'_, AppState>, name: String, exe_path: String, profile_id: Option<i64>) -> Res<GameEntry> {
    state.engine.add_game(name, exe_path, profile_id)
}

#[tauri::command]
fn update_game(state: State<'_, AppState>, game: GameEntry) -> Res<()> {
    state.engine.update_game(game)
}

#[tauri::command]
fn delete_game(state: State<'_, AppState>, id: i64) -> Res<()> {
    state.engine.delete_game(id)
}

#[tauri::command]
async fn pick_executable(app: AppHandle) -> Option<String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .add_filter("Windows executable", &["exe"])
        .pick_file(move |path| {
            let _ = tx.send(path.map(|p| p.to_string()));
        });
    rx.await.ok().flatten()
}

// ---------------------------------------------------------------------------
// Profiles
// ---------------------------------------------------------------------------

#[tauri::command]
fn list_profiles(state: State<'_, AppState>) -> Vec<GameProfile> {
    state.engine.profiles()
}

#[tauri::command]
fn create_profile(state: State<'_, AppState>, profile: NewProfile) -> Res<GameProfile> {
    state.engine.create_profile(profile)
}

#[tauri::command]
fn update_profile(state: State<'_, AppState>, profile: GameProfile) -> Res<()> {
    state.engine.update_profile(profile)
}

#[tauri::command]
fn set_default_profile(state: State<'_, AppState>, id: i64) -> Res<()> {
    state.engine.set_default_profile(id)
}

#[tauri::command]
fn delete_profile(state: State<'_, AppState>, id: i64) -> Res<()> {
    state.engine.delete_profile(id)
}

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------

#[tauri::command]
fn list_sessions(state: State<'_, AppState>, limit: Option<i64>) -> Vec<SessionReport> {
    state.engine.db.list_sessions(limit.unwrap_or(50).clamp(1, 500))
}

#[tauri::command]
fn list_changes(state: State<'_, AppState>, limit: Option<i64>) -> Vec<ChangeRecord> {
    state.engine.db.list_changes(limit.unwrap_or(100).clamp(1, 500))
}

#[tauri::command]
fn list_logs(state: State<'_, AppState>, limit: Option<i64>) -> Vec<LogEntry> {
    state.engine.db.list_logs(limit.unwrap_or(200).clamp(1, 1000))
}

// ---------------------------------------------------------------------------
// Benchmarks
// ---------------------------------------------------------------------------

#[tauri::command]
fn start_benchmark(state: State<'_, AppState>, label: String, game_name: Option<String>) -> Res<()> {
    state.engine.start_benchmark(label, game_name)
}

#[tauri::command]
fn stop_benchmark(state: State<'_, AppState>, notes: Option<String>) -> Res<BenchmarkRun> {
    state.engine.stop_benchmark(notes.unwrap_or_default())
}

#[tauri::command]
fn is_benchmarking(state: State<'_, AppState>) -> bool {
    state.engine.is_benchmarking()
}

#[tauri::command]
fn list_benchmarks(state: State<'_, AppState>, limit: Option<i64>) -> Vec<BenchmarkRun> {
    state.engine.db.list_benchmarks(limit.unwrap_or(50).clamp(1, 200))
}

#[tauri::command]
fn benchmark_samples(state: State<'_, AppState>, run_id: i64) -> Vec<BenchmarkSample> {
    state.engine.db.benchmark_samples(run_id)
}

#[tauri::command]
fn delete_benchmark(state: State<'_, AppState>, id: i64) -> Res<()> {
    state.engine.db.delete_benchmark(id)
}

#[tauri::command]
fn compare_benchmarks(state: State<'_, AppState>, baseline_id: i64, candidate_id: i64) -> Res<BenchmarkComparison> {
    let runs = state.engine.db.list_benchmarks(200);
    let base = runs.iter().find(|r| r.id == baseline_id).ok_or("Baseline run not found")?;
    let cand = runs.iter().find(|r| r.id == candidate_id).ok_or("Candidate run not found")?;
    Ok(rasti_core::benchmark_engine::compare(base, cand))
}

// ---------------------------------------------------------------------------
// Meta / misc
// ---------------------------------------------------------------------------

#[tauri::command]
fn get_meta() -> serde_json::Value {
    let data_dir = rasti_core::configuration::data_dir();
    let presentmon = ["PresentMon.exe", "PresentMon-2.2.0-x64.exe"]
        .iter()
        .map(|n| data_dir.join(n))
        .find(|p| p.exists())
        .map(|p| p.to_string_lossy().to_string());
    serde_json::json!({
        "version": env!("CARGO_PKG_VERSION"),
        "data_dir": data_dir.to_string_lossy(),
        "elevated": rasti_core::winapi::is_elevated(),
        "presentmon": presentmon,
        "os": rasti_core::winapi::read_hklm_string(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion", "ProductName").unwrap_or_else(|| "Windows".into()),
        "cpu_name": rasti_core::winapi::read_hklm_string(r"HARDWARE\DESCRIPTION\System\CentralProcessor\0", "ProcessorNameString").unwrap_or_default(),
    })
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    if let Some(flag) = app.try_state::<LoopFlag>() {
        flag.0.store(false, Ordering::SeqCst);
    }
    if let Some(state) = app.try_state::<AppState>() {
        let _ = state.engine.restore_all();
    }
    app.exit(0);
}

#[tauri::command]
fn hide_window(app: AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.hide();
    }
}

// ---------------------------------------------------------------------------
// Monitoring loop
// ---------------------------------------------------------------------------

fn spawn_monitor_loop(app: AppHandle, engine: Arc<Engine>, flag: Arc<AtomicBool>) {
    std::thread::Builder::new()
        .name("rasti-monitor".into())
        .spawn(move || {
            while flag.load(Ordering::SeqCst) {
                let cfg = engine.config();
                let interval = cfg.monitoring_interval_ms;
                if engine.is_monitoring() {
                    let snap = engine.tick();
                    let _ = app.emit("snapshot", &snap);
                    for ev in engine.drain_events() {
                        let _ = app.emit("game-event", &ev);
                    }
                }
                std::thread::sleep(std::time::Duration::from_millis(interval));
            }
        })
        .expect("failed to spawn monitor thread");
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Keep the WebView2 cache/user-data on the same local data directory as the
    // rest of the app (D:\RastiBoost\data by default, or <exe_dir>\data in portable mode).
    if std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").is_none() {
        let wv_dir = rasti_core::configuration::data_dir().join("webview2");
        let _ = std::fs::create_dir_all(&wv_dir);
        std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", wv_dir);
    }
    let engine = match Engine::new() {
        Ok(e) => e,
        Err(err) => {
            eprintln!("FATAL: cannot initialise RASTI BOOST engine: {err}");
            std::process::exit(1);
        }
    };
    let _ = engine.ensure_default_profile();

    let flag = Arc::new(AtomicBool::new(true));
    let flag_for_setup = flag.clone();
    let engine_for_setup = engine.clone();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState { engine: engine.clone() })
        .manage(LoopFlag(flag.clone()))
        .invoke_handler(tauri::generate_handler![
            get_snapshot,
            set_monitoring,
            get_history,
            get_config,
            update_config,
            plan_preview,
            apply_plan,
            restore_all,
            lower_priority,
            terminate_process,
            get_overlays,
            get_insights,
            open_overlay_settings,
            list_games,
            add_game,
            update_game,
            delete_game,
            pick_executable,
            list_profiles,
            create_profile,
            update_profile,
            set_default_profile,
            delete_profile,
            list_sessions,
            list_changes,
            list_logs,
            start_benchmark,
            stop_benchmark,
            is_benchmarking,
            list_benchmarks,
            benchmark_samples,
            delete_benchmark,
            compare_benchmarks,
            get_meta,
            quit_app,
            hide_window,
        ])
        .setup(move |app| {
            let handle = app.handle().clone();
            tray::build_tray(&handle)?;
            spawn_monitor_loop(handle.clone(), engine_for_setup.clone(), flag_for_setup.clone());

            // Close-to-tray: hide instead of exiting when the window is closed.
            if let Some(window) = app.get_webview_window("main") {
                let w = window.clone();
                window.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = w.hide();
                    }
                });
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running RASTI BOOST");
}
