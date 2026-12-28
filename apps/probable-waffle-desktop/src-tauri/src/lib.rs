use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, Runtime,
};

mod steam;
#[cfg(all(any(windows, target_os = "linux"), feature = "self-updater"))]
mod updates;

/// Locks or unlocks the cursor to the application window.
///
/// Called from Angular via `invoke('set_cursor_grab', { grab: true | false })`.
///
/// Used for RTS edge-scroll panning — locking the cursor prevents accidental
/// clicks outside the window during intense gameplay.
///
/// NOTE: On macOS, `set_cursor_grab` may fall back to cursor hiding only due
/// to OS-level restrictions. This is a known Tauri / WKWebView limitation.
#[tauri::command]
fn set_cursor_grab<R: Runtime>(app: AppHandle<R>, grab: bool) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Could not find main window".to_string())?;

    window
        .set_cursor_grab(grab)
        .map_err(|e| format!("set_cursor_grab failed: {e}"))
}

/// Exits the application cleanly.
///
/// Called from Angular via `invoke('quit')` — shown as a Quit button on the
/// home screen when running as a desktop app.
#[tauri::command]
fn quit<R: Runtime>(app: AppHandle<R>) {
    app.exit(0);
}

/// Returns the application version string from Cargo.toml.
///
/// Called from Angular via `invoke('get_app_version')` to display the version
/// in the main menu and splash screen.
#[tauri::command]
fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

/// Toggles fullscreen on the main window.
/// Called from Angular's Settings page via `invoke('toggle_fullscreen')`.
#[tauri::command]
fn toggle_fullscreen<R: Runtime>(app: AppHandle<R>) -> Result<bool, String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Could not find main window".to_string())?;
    let is_fullscreen = window
        .is_fullscreen()
        .map_err(|e| format!("is_fullscreen failed: {e}"))?;
    window
        .set_fullscreen(!is_fullscreen)
        .map_err(|e| format!("set_fullscreen failed: {e}"))?;
    Ok(!is_fullscreen)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let steam_state = steam::SteamState::init();

    tauri::Builder::default()
        .manage(steam_state)
        // Prevent multiple instances — focuses the existing window instead of opening another.
        // When Windows fires a protocol URL (e.g. OAuth callback), it spawns a new process with
        // the URL in argv. The plugin's `deep-link` feature forwards it before this callback.
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
        // Automatically saves and restores window position, size, maximized, and fullscreen state
        .plugin(tauri_plugin_window_state::Builder::default().build())
        // Native desktop notifications (game saved, match ready, etc.)
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            // ── Deep-link scheme registration ──────────────────────────────────────
            // Windows installers and macOS bundles register the scheme. Windows dev
            // builds and Linux builds need runtime registration.
            #[cfg(any(target_os = "linux", all(debug_assertions, windows)))]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                if let Err(e) = app.deep_link().register_all() {
                    eprintln!("[deep-link] dev-mode registration failed: {e}");
                }
            }

            // ── DevTools (debug builds with explicit `devtools` feature only) ──────
            #[cfg(all(debug_assertions, feature = "devtools"))]
            if let Some(window) = app.get_webview_window("main") {
                window.open_devtools();
            }

            // ── System tray ──────────────────────────────────────────────────────────
            let show_hide_item =
                MenuItemBuilder::with_id("show_hide", "Show / Hide Window").build(app)?;
            let quit_item =
                MenuItemBuilder::with_id("quit", "Quit Ashes of the Ancients").build(app)?;

            let tray_menu = MenuBuilder::new(app)
                .item(&show_hide_item)
                .separator()
                .item(&quit_item)
                .build()?;

            let mut tray_builder = TrayIconBuilder::new();
            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            tray_builder
                .menu(&tray_menu)
                .tooltip("Ashes of the Ancients")
                // Left-click toggles window visibility; right-click opens the menu
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().0.as_str() {
                    "show_hide" => {
                        if let Some(window) = app.get_webview_window("main") {
                            if window.is_visible().unwrap_or(false) {
                                let _ = window.hide();
                            } else {
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    // Left-click toggles show/hide; double-click always shows
                    match event {
                        TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } => {
                            let app = tray.app_handle();
                            if let Some(window) = app.get_webview_window("main") {
                                if window.is_visible().unwrap_or(false) {
                                    let _ = window.hide();
                                } else {
                                    let _ = window.show();
                                    let _ = window.set_focus();
                                }
                            }
                        }
                        TrayIconEvent::DoubleClick {
                            button: MouseButton::Left,
                            ..
                        } => {
                            let app = tray.app_handle();
                            if let Some(window) = app.get_webview_window("main") {
                                let _ = window.show();
                                let _ = window.unminimize();
                                let _ = window.set_focus();
                            }
                        }
                        _ => {}
                    }
                })
                .build(app)?;

            #[cfg(all(any(windows, target_os = "linux"), feature = "self-updater"))]
            if let Err(error) = updates::check_on_startup(app.handle()) {
                eprintln!("[updater] {error}");
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            set_cursor_grab,
            quit,
            get_app_version,
            toggle_fullscreen,
            steam::get_steam_status,
            steam::steam_unlock_achievement
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
