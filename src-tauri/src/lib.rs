//! RASTI BOOST - Tauri shell.
//!
//! This crate is a thin, validating shell around `rasti-core`. Every command
//! below validates its arguments, delegates to the engine and returns typed
//! data. No system-management logic lives here.

use rasti_core::cleaner::{CleanReport, CleanResult};
use rasti_core::engine::{Engine, HistoryPoint, RestoreResult};
use rasti_core::sync::SyncSummary;
use rasti_core::types::*;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::DialogExt;

mod tray;
mod updater;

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
fn set_monitoring(app: AppHandle, state: State<'_, AppState>, on: bool) -> bool {
    let res = state.engine.set_monitoring(on);
    // Push the new flag right away so the UI does not wait for the next tick.
    if let Some(snap) = state.engine.cached_snapshot() {
        let _ = app.emit("snapshot", &snap);
    }
    res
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
fn update_config(app: AppHandle, state: State<'_, AppState>, config: AppConfig) -> Res<AppConfig> {
    let cfg = state.engine.update_config(config)?;
    let _ = app.emit("config", &cfg);
    sync_osd_window(&app, &cfg);
    Ok(cfg)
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
// Boost Now hotkey
// ---------------------------------------------------------------------------

#[tauri::command]
fn boost_now(state: State<'_, AppState>) -> Vec<ActionResult> {
    state.engine.boost_now()
}

/// Global hotkey Ctrl+Alt+B: applies the approved optimization plan at once.
fn spawn_hotkey_thread(app: AppHandle, engine: Arc<Engine>) {
    std::thread::Builder::new()
        .name("rasti-hotkey".into())
        .spawn(move || unsafe {
            use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
                RegisterHotKey, UnregisterHotKey, MOD_ALT, MOD_CONTROL, VK_B,
            };
            use windows_sys::Win32::UI::WindowsAndMessaging::{GetMessageW, MSG, WM_HOTKEY};
            const HOTKEY_ID: i32 = 0xB005;
            let mods = MOD_CONTROL | MOD_ALT;
            if RegisterHotKey(std::ptr::null_mut(), HOTKEY_ID, mods, VK_B as u32) == 0 {
                tracing::warn!("could not register the Ctrl+Alt+B hotkey");
                return;
            }
            let mut msg: MSG = std::mem::zeroed();
            while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
                if msg.message == WM_HOTKEY && msg.wParam == HOTKEY_ID as usize {
                    if engine.config().hotkey_enabled {
                        let results = engine.boost_now();
                        let applied = results.iter().filter(|r| r.success).count();
                        let _ = app.emit(
                            "boost-now",
                            serde_json::json!({"applied": applied, "total": results.len()}),
                        );
                    }
                }
            }
            UnregisterHotKey(std::ptr::null_mut(), HOTKEY_ID);
        })
        .expect("failed to spawn hotkey thread");
}

// ---------------------------------------------------------------------------
// Smart cleaner
// ---------------------------------------------------------------------------

#[tauri::command]
fn scan_cleaner(state: State<'_, AppState>) -> CleanReport {
    state.engine.scan_cleaner()
}

#[tauri::command]
fn clean_cleaner(state: State<'_, AppState>, categories: Vec<String>) -> CleanResult {
    state.engine.clean_cleaner(categories)
}

// ---------------------------------------------------------------------------
// Shared profiles & cloud-folder sync
// ---------------------------------------------------------------------------

#[tauri::command]
async fn export_profile(app: AppHandle, state: State<'_, AppState>, id: i64) -> Res<Option<String>> {
    let json = state.engine.export_shared_profile(id)?;
    let name = state
        .engine
        .profiles()
        .into_iter()
        .find(|p| p.id == id)
        .map(|p| p.name)
        .unwrap_or_else(|| "profile".into());
    let safe: String = name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect();
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .add_filter("RASTI BOOST profile", &["json"])
        .set_file_name(format!("{safe}.rastiprofile.json"))
        .save_file(move |path| {
            let _ = tx.send(path.map(|p| p.to_string()));
        });
    let Some(path) = rx.await.ok().flatten() else {
        return Ok(None);
    };
    std::fs::write(&path, json).map_err(|e| format!("cannot write profile: {e}"))?;
    Ok(Some(path))
}

#[tauri::command]
async fn import_profile(app: AppHandle, state: State<'_, AppState>) -> Res<Option<GameProfile>> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .add_filter("RASTI BOOST profile", &["json"])
        .pick_file(move |path| {
            let _ = tx.send(path.map(|p| p.to_string()));
        });
    let Some(path) = rx.await.ok().flatten() else {
        return Ok(None);
    };
    let text = std::fs::read_to_string(&path).map_err(|e| format!("cannot read profile: {e}"))?;
    let created = state.engine.import_shared_profile(&text)?;
    Ok(Some(created))
}

#[tauri::command]
async fn pick_folder(app: AppHandle) -> Option<String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog().file().pick_folder(move |path| {
        let _ = tx.send(path.map(|p| p.to_string()));
    });
    rx.await.ok().flatten()
}

#[tauri::command]
fn cloud_export(state: State<'_, AppState>, dir: String) -> Res<SyncSummary> {
    state.engine.cloud_export(&dir)
}

#[tauri::command]
fn cloud_import(state: State<'_, AppState>, dir: String) -> Res<SyncSummary> {
    state.engine.cloud_import(&dir)
}

#[tauri::command]
fn open_external(url: String) -> Res<()> {
    let u = url.trim();
    let ok_host = u.starts_with("https://") || u.starts_with("http://");
    if !ok_host || u.len() > 2000 || u.contains('"') || u.contains(' ') {
        return Err("Only web links can be opened.".into());
    }
    std::process::Command::new("rundll32.exe")
        .args(["url.dll,FileProtocolHandler", u])
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Auto-update
// ---------------------------------------------------------------------------

#[tauri::command]
async fn check_update() -> Res<updater::UpdateInfo> {
    tauri::async_runtime::spawn_blocking(updater::check_latest)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn install_update(app: AppHandle, state: State<'_, AppState>, info: updater::UpdateInfo) -> Res<()> {
    let path = tauri::async_runtime::spawn_blocking(move || updater::download_update(&info))
        .await
        .map_err(|e| e.to_string())??;
    // Restore temporary system changes before the installer closes this app.
    let _ = state.engine.restore_all();
    updater::launch_installer(&path)?;
    std::thread::sleep(std::time::Duration::from_millis(700));
    app.exit(0);
    Ok(())
}

// ---------------------------------------------------------------------------
// Elevation
// ---------------------------------------------------------------------------

/// Restart as administrator after the user accepts the Windows UAC prompt.
#[tauri::command]
fn relaunch_as_admin(app: AppHandle, state: State<'_, AppState>) -> Res<()> {
    let _ = state.engine.restore_all();
    if rasti_core::winapi::relaunch_elevated() {
        app.exit(0);
        Ok(())
    } else {
        Err("Administrator permission was declined.".into())
    }
}

// ---------------------------------------------------------------------------
// Meta / misc
// ---------------------------------------------------------------------------

/// Days since a registry driver date written as M-D-YYYY.
fn driver_age_days(raw: &str) -> Option<i64> {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|c| c.is_ascii_digit() || *c == '-')
        .collect();
    let parts: Vec<&str> = cleaned.split('-').collect();
    if parts.len() != 3 {
        return None;
    }
    let m: i64 = parts[0].parse().ok()?;
    let d: i64 = parts[1].parse().ok()?;
    let y: i64 = parts[2].parse().ok()?;
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) || !(2000..=2100).contains(&y) {
        return None;
    }
    // Days since 1970-01-01 (civil-from-days algorithm).
    let y2 = if m <= 2 { y - 1 } else { y };
    let era = if y2 >= 0 { y2 } else { y2 - 399 } / 400;
    let yoe = y2 - era * 400;
    let mp = (m + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146097 + doe - 719468;
    let now_days = rasti_core::database::now_ts() / 86400;
    Some(now_days - days)
}

#[tauri::command]
fn get_meta(state: State<'_, AppState>) -> serde_json::Value {
    let data_dir = rasti_core::configuration::data_dir();
    let (fps_ready, fps_reason) = state.engine.fps_status();
    let (driver_version, driver_date) = rasti_core::winapi::read_gpu_driver();
    let age = driver_date.as_deref().and_then(driver_age_days);
    let portable = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.join("portable.flag").is_file()))
        .unwrap_or(false);
    serde_json::json!({
        "version": env!("CARGO_PKG_VERSION"),
        "data_dir": data_dir.to_string_lossy(),
        "elevated": rasti_core::winapi::is_elevated(),
        "fps_ready": fps_ready,
        "fps_reason": fps_reason,
        "gpu_driver_version": driver_version,
        "gpu_driver_date": driver_date,
        "driver_age_days": age,
        "portable": portable,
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

/// Position, show or hide the in-game OSD window according to config.
fn sync_osd_window(app: &AppHandle, cfg: &AppConfig) {
    let Some(w) = app.get_webview_window("osd") else {
        return;
    };
    let osd = &cfg.osd;
    if !osd.enabled {
        if w.is_visible().unwrap_or(false) {
            let _ = w.hide();
        }
        return;
    }
    let _ = w.set_ignore_cursor_events(true);
    let _ = w.set_always_on_top(true);

    if let Ok(Some(monitor)) = app.primary_monitor() {
        let scale = monitor.scale_factor();
        let mw = monitor.size().width as f64 / scale;
        let mh = monitor.size().height as f64 / scale;
        let wscale = w.scale_factor().unwrap_or(1.0);
        let (ww, wh) = match w.inner_size() {
            Ok(s) => (s.width as f64 / wscale, s.height as f64 / wscale),
            Err(_) => (420.0, 180.0),
        };
        let margin = 24.0;
        let (x, y) = match osd.position.as_str() {
            "top_center" => ((mw - ww) / 2.0, margin),
            "top_right" => (mw - ww - margin, margin),
            "bottom_left" => (margin, mh - wh - margin),
            "bottom_right" => (mw - ww - margin, mh - wh - margin),
            _ => (margin, margin),
        };
        let _ = w.set_position(tauri::LogicalPosition::new(x.max(0.0), y.max(0.0)));
    }

    if !w.is_visible().unwrap_or(false) {
        let _ = w.show();
    }
}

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
                } else if let Some(snap) = engine.cached_snapshot() {
                    // Still push the cached state so the UI reflects toggles made
                    // from the tray or another window.
                    let _ = app.emit("snapshot", &snap);
                }
                sync_osd_window(&app, &cfg);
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
            boost_now,
            scan_cleaner,
            clean_cleaner,
            export_profile,
            import_profile,
            pick_folder,
            cloud_export,
            cloud_import,
            open_external,
            check_update,
            install_update,
            relaunch_as_admin,
        ])
        .setup(move |app| {
            // The FPS engine reads Windows present events, which needs an elevated
            // process. When enabled, ask Windows for elevation right away so the
            // user does not have to start the app manually as administrator.
            if !rasti_core::winapi::is_elevated() && engine_for_setup.config().auto_elevate {
                if rasti_core::winapi::relaunch_elevated() {
                    std::process::exit(0);
                }
            }
            let handle = app.handle().clone();
            tray::build_tray(&handle)?;
            spawn_hotkey_thread(handle.clone(), engine_for_setup.clone());

            // In-game OSD window: transparent, always on top, click-through.
            let osd = WebviewWindowBuilder::new(app, "osd", WebviewUrl::App("osd.html".into()))
                .title("RASTI BOOST OSD")
                .inner_size(460.0, 420.0)
                .decorations(false)
                .transparent(true)
                .always_on_top(true)
                .skip_taskbar(true)
                .resizable(false)
                .focused(false)
                .visible(false)
                .build();
            match osd {
                Ok(w) => {
                    let _ = w.set_ignore_cursor_events(true);
                }
                Err(e) => tracing::warn!("could not create OSD window: {e}"),
            }

            spawn_monitor_loop(handle.clone(), engine_for_setup.clone(), flag_for_setup.clone());

            if engine_for_setup.config().start_minimized {
                if let Some(main) = app.get_webview_window("main") {
                    let _ = main.hide();
                }
            }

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
