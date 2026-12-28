use serde::Serialize;
use tauri::State;

/// Snapshot of Steamworks integration status exposed to the frontend.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SteamStatus {
    /// True when this binary was compiled with the `steam` Cargo feature.
    pub enabled: bool,
    /// True when the Steamworks client initialized against a running Steam client.
    pub initialized: bool,
    /// Active Steam App ID when initialized.
    pub app_id: Option<u32>,
    /// Current Steam persona name when initialized.
    pub persona_name: Option<String>,
}

#[cfg(feature = "steam")]
mod inner {
    use super::SteamStatus;
    use std::sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    };
    use std::thread::{self, JoinHandle};
    use std::time::Duration;
    use steamworks::{AppId, Client};

    pub struct SteamState {
        client: Option<Mutex<Client>>,
        status: SteamStatus,
        stop_flag: Arc<AtomicBool>,
        callback_thread: Option<JoinHandle<()>>,
    }

    impl SteamState {
        pub fn init() -> Self {
            // If a real Steam App ID is baked into a release build, ask Steam to relaunch
            // the binary through the Steam client when started directly.
            if !cfg!(debug_assertions) {
                if let Some(app_id) = option_env!("AOTA_STEAM_APP_ID")
                    .and_then(|value| value.trim().parse::<u32>().ok())
                {
                    if steamworks::restart_app_if_necessary(AppId(app_id)) {
                        std::process::exit(0);
                    }
                }
            }

            let stop_flag = Arc::new(AtomicBool::new(false));
            match Client::init() {
                Ok(client) => {
                    let app_id = client.utils().app_id().0;
                    let persona_name = client.friends().name();
                    let status = SteamStatus {
                        enabled: true,
                        initialized: true,
                        app_id: Some(app_id),
                        persona_name: Some(persona_name),
                    };

                    // Pump Steam callbacks periodically so overlay notifications and
                    // achievement store confirmations stay responsive.
                    let callback_client = client.clone();
                    let thread_stop = Arc::clone(&stop_flag);
                    let callback_thread = thread::spawn(move || {
                        while !thread_stop.load(Ordering::Relaxed) {
                            callback_client.run_callbacks();
                            thread::sleep(Duration::from_millis(100));
                        }
                    });

                    Self {
                        client: Some(Mutex::new(client)),
                        status,
                        stop_flag,
                        callback_thread: Some(callback_thread),
                    }
                }
                Err(error) => {
                    eprintln!("[steam] Steamworks initialization skipped: {error}");
                    Self {
                        client: None,
                        status: SteamStatus {
                            enabled: true,
                            initialized: false,
                            app_id: None,
                            persona_name: None,
                        },
                        stop_flag,
                        callback_thread: None,
                    }
                }
            }
        }

        pub fn status(&self) -> SteamStatus {
            self.status.clone()
        }

        pub fn unlock_achievement(&self, achievement_id: &str) -> Result<bool, String> {
            let trimmed = achievement_id.trim();
            if trimmed.is_empty() {
                return Ok(false);
            }
            let Some(client_mutex) = &self.client else {
                return Ok(false);
            };
            let client = client_mutex
                .lock()
                .map_err(|_| "Steamworks client lock poisoned".to_string())?;
            let user_stats = client.user_stats();
            let achievement = user_stats.achievement(trimmed);
            if achievement.get().unwrap_or(false) {
                return Ok(false);
            }
            achievement
                .set()
                .map_err(|_| format!("Failed to set Steam achievement '{trimmed}'"))?;
            user_stats
                .store_stats()
                .map_err(|_| format!("Failed to store Steam stats for '{trimmed}'"))?;
            Ok(true)
        }
    }

    impl Drop for SteamState {
        fn drop(&mut self) {
            self.stop_flag.store(true, Ordering::Relaxed);
            if let Some(handle) = self.callback_thread.take() {
                let _ = handle.join();
            }
        }
    }
}

#[cfg(not(feature = "steam"))]
mod inner {
    use super::SteamStatus;

    pub struct SteamState;

    impl SteamState {
        pub fn init() -> Self {
            Self
        }

        pub fn status(&self) -> SteamStatus {
            SteamStatus {
                enabled: false,
                initialized: false,
                app_id: None,
                persona_name: None,
            }
        }

        pub fn unlock_achievement(&self, _achievement_id: &str) -> Result<bool, String> {
            Ok(false)
        }
    }
}

pub use inner::SteamState;

#[tauri::command]
pub fn get_steam_status(steam: State<'_, SteamState>) -> SteamStatus {
    steam.status()
}

#[tauri::command]
pub fn steam_unlock_achievement(
    steam: State<'_, SteamState>,
    achievement_id: String,
) -> Result<bool, String> {
    steam.unlock_achievement(&achievement_id)
}
