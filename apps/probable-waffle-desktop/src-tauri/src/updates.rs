use std::time::Duration;

use tauri::{async_runtime, AppHandle, Manager};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_updater::UpdaterExt;

/// Checks once per launch of a signed release. Linux packages installed through
/// a package manager are updated through that package manager.
pub fn check_on_startup(app: &AppHandle) -> tauri::Result<()> {
    if cfg!(debug_assertions) || !app.config().plugins.0.contains_key("updater") {
        return Ok(());
    }
    #[cfg(target_os = "linux")]
    if std::env::var_os("APPIMAGE").is_none() {
        return Ok(());
    }

    app.plugin(tauri_plugin_dialog::init())?;
    app.plugin(tauri_plugin_updater::Builder::new().build())?;

    let app = app.clone();
    async_runtime::spawn(async move {
        if let Err(error) = prepare_update(&app).await {
            eprintln!("[updater] {error}");
        }
    });
    Ok(())
}

/// Downloads and verifies the update in the background. The player chooses
/// when to interrupt the running game and apply it.
async fn prepare_update(app: &AppHandle) -> tauri_plugin_updater::Result<()> {
    let updater = app
        .updater_builder()
        .timeout(Duration::from_secs(300))
        .build()?;
    let Some(update) = updater.check().await? else {
        return Ok(());
    };
    let bytes = update.download(|_, _| {}, || {}).await?;
    let Some(window) = app.get_webview_window("main") else {
        return Ok(());
    };

    let app = app.clone();
    app.dialog()
        .message(format!(
            "Version {} is ready to install. Save your game before restarting.",
            update.version
        ))
        .title("Ashes of the Ancients update")
        .parent(&window)
        .buttons(MessageDialogButtons::OkCancelCustom(
            "Install and restart".into(),
            "Later".into(),
        ))
        .show(move |install| {
            if !install {
                return;
            }
            async_runtime::spawn_blocking(move || {
                match update.install(bytes) {
                    // The Windows installer exits the app and relaunches it.
                    Ok(()) => {
                        #[cfg(target_os = "linux")]
                        app.restart();
                    }
                    Err(error) => {
                        eprintln!("[updater] {error}");
                        app.dialog()
                            .message("The update could not be installed. Try again after restarting.")
                            .title("Ashes of the Ancients update")
                            .kind(MessageDialogKind::Error)
                            .parent(&window)
                            .show(|_| {});
                    }
                }
            });
        });
    Ok(())
}
