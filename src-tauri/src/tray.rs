//! System tray integration.

use crate::AppState;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Runtime};

fn show_main<R: Runtime>(app: &AppHandle<R>) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

pub fn build_tray<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open RASTI BOOST", true, None::<&str>)?;
    let status = MenuItem::with_id(app, "status", "Smart Gaming Resource Optimizer", false, None::<&str>)?;
    let start = MenuItem::with_id(app, "start", "Start monitoring", true, None::<&str>)?;
    let stop = MenuItem::with_id(app, "stop", "Stop monitoring", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Exit", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;

    let menu = Menu::with_items(app, &[&open, &status, &sep1, &start, &stop, &sep2, &quit])?;

    let mut builder = TrayIconBuilder::with_id("rasti-tray")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("RASTI BOOST — Smart Gaming Resource Optimizer")
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show_main(app),
            "start" => {
                if let Some(st) = app.try_state::<AppState>() {
                    st.engine.set_monitoring(true);
                    if let Some(snap) = st.engine.cached_snapshot() {
                        let _ = app.emit("snapshot", &snap);
                    }
                }
            }
            "stop" => {
                if let Some(st) = app.try_state::<AppState>() {
                    st.engine.set_monitoring(false);
                    if let Some(snap) = st.engine.cached_snapshot() {
                        let _ = app.emit("snapshot", &snap);
                    }
                }
            }
            "quit" => {
                if let Some(flag) = app.try_state::<crate::LoopFlag>() {
                    flag.0.store(false, std::sync::atomic::Ordering::SeqCst);
                }
                if let Some(st) = app.try_state::<AppState>() {
                    let _ = st.engine.restore_all();
                }
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    Ok(())
}
