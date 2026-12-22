use serde_json::json;
use std::io::Write;
use std::sync::Mutex;

/// Lightweight native Discord Rich Presence IPC client.
/// Safely no-ops when Discord desktop isn't running or IPC is disabled in Settings.
pub struct DiscordRpcState {
    pub enabled: Mutex<bool>,
    pub client_id: String,
    pub last_status: Mutex<String>,
}

impl Default for DiscordRpcState {
    fn default() -> Self {
        Self {
            enabled: Mutex::new(true),
            client_id: "1320000000000000000".to_string(), // Replace with real Discord App ID in Settings/build
            last_status: Mutex::new(String::new()),
        }
    }
}

impl DiscordRpcState {
    pub fn set_enabled(&self, enabled: bool) {
        if let Ok(mut g) = self.enabled.lock() {
            *g = enabled;
        }
    }

    pub fn update_activity(&self, details: &str, state: &str) -> Result<bool, String> {
        let enabled = self.enabled.lock().map(|g| *g).unwrap_or(false);
        if !enabled {
            return Ok(false);
        }

        if let Ok(mut last) = self.last_status.lock() {
            *last = format!("{details} | {state}");
        }

        #[cfg(target_os = "windows")]
        {
            let pipe_path = r"\\.\pipe\discord-ipc-0";
            let Ok(mut pipe) = std::fs::OpenOptions::new().write(true).open(pipe_path) else {
                // Discord isn't open — silently skip without erroring the UI.
                return Ok(false);
            };

            let handshake = json!({
                "v": 1,
                "client_id": self.client_id
            })
            .to_string();
            let _ = write_ipc_frame(&mut pipe, 0, &handshake);

            let activity = json!({
                "cmd": "SET_ACTIVITY",
                "args": {
                    "pid": std::process::id(),
                    "activity": {
                        "details": details,
                        "state": state,
                        "assets": {
                            "large_image": "fatgoats_logo",
                            "large_text": "FatGoats Studios Launcher"
                        },
                        "buttons": [
                            { "label": "Join FatGoats Discord", "url": "https://discord.gg/fUhVgUEU4Q" }
                        ]
                    }
                },
                "nonce": uuid::Uuid::new_v4().to_string()
            })
            .to_string();

            let _ = write_ipc_frame(&mut pipe, 1, &activity);
            return Ok(true);
        }

        #[cfg(not(target_os = "windows"))]
        {
            let _ = (details, state);
            Ok(false)
        }
    }
}

#[cfg(target_os = "windows")]
fn write_ipc_frame(pipe: &mut std::fs::File, opcode: u32, payload: &str) -> std::io::Result<()> {
    let bytes = payload.as_bytes();
    pipe.write_all(&opcode.to_le_bytes())?;
    pipe.write_all(&(bytes.len() as u32).to_le_bytes())?;
    pipe.write_all(bytes)?;
    pipe.flush()
}
