mod auth;
mod commands;
mod conflicts;
mod crash;
mod discord_rpc;
mod downloader;
mod github_sync;
mod manifest;
mod minecraft;
mod models;
mod paths;
mod protocol;
mod security;
mod server_ping;
mod system;
mod updater;

use commands::AppState;
use discord_rpc::DiscordRpcState;
use downloader::DownloadController;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    protocol::register_windows_protocol();

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.show();
                let _ = win.set_focus();
            }
            for arg in args {
                if let Some(pack_id) = protocol::parse_protocol_uri(&arg) {
                    let _ = app.emit("protocol-launch", pack_id);
                }
            }
        }))
        .manage(AppState {
            downloads: DownloadController::default(),
            discord: DiscordRpcState::default(),
        })
        .setup(|app| {
            // Check launch args for fatgoats:// deep link
            for arg in std::env::args() {
                if let Some(pack_id) = protocol::parse_protocol_uri(&arg) {
                    let handle = app.handle().clone();
                    tauri::async_runtime::spawn(async move {
                        tokio::time::sleep(std::time::Duration::from_millis(900)).await;
                        let _ = handle.emit("protocol-launch", pack_id);
                    });
                }
            }

            // Build Windows system tray icon & context menu
            let show_item = MenuItem::with_id(app, "show", "Open FatGoats Launcher", true, None::<&str>)?;
            let discord_item = MenuItem::with_id(app, "discord", "Join FatGoats Discord", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &discord_item, &quit_item])?;

            if let Some(icon) = app.default_window_icon().cloned() {
                let _ = TrayIconBuilder::new()
                    .icon(icon)
                    .tooltip("FatGoats Launcher")
                    .menu(&menu)
                    .on_menu_event(|app, event| match event.id().as_ref() {
                        "show" => {
                            if let Some(win) = app.get_webview_window("main") {
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                        "discord" => {
                            let _ = std::process::Command::new("cmd")
                                .args(["/C", "start", "", models::DISCORD_INVITE_URL])
                                .spawn();
                        }
                        "quit" => {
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
                            let app = tray.app_handle();
                            if let Some(win) = app.get_webview_window("main") {
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                    })
                    .build(app);
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::cmd_fetch_manifest,
            commands::cmd_load_settings,
            commands::cmd_save_settings,
            commands::cmd_detect_system_specs,
            commands::cmd_preflight_check,
            commands::cmd_sync_pack,
            commands::cmd_pause_download,
            commands::cmd_cancel_download,
            commands::cmd_launch_pack,
            commands::cmd_ping_server,
            commands::cmd_run_diagnostics,
            commands::cmd_scan_conflicts,
            commands::cmd_list_crash_reports,
            commands::cmd_list_local_assets,
            commands::cmd_toggle_local_asset,
            commands::cmd_backup_world,
            commands::cmd_open_instance_folder,
            commands::cmd_create_shortcut,
            commands::cmd_sync_cloud_options,
            commands::cmd_ms_start_device_code,
            commands::cmd_ms_poll_device_code,
            commands::cmd_create_offline_account,
            commands::cmd_sign_out_minecraft,
            commands::cmd_discord_set_presence,
            commands::cmd_check_update,
            commands::cmd_install_update,
            commands::cmd_admin_login,
            commands::cmd_admin_check_saved_session,
            commands::cmd_admin_logout,
            commands::cmd_admin_publish_manifest,
            commands::cmd_admin_upload_asset,
            commands::cmd_admin_fetch_snapshot,
            commands::cmd_hash_local_file,
            commands::cmd_submit_feedback,
            commands::cmd_launch_external_exe,
            commands::cmd_hide_to_tray,
            commands::cmd_github_auto_pull,
            commands::cmd_fetch_repo_activity,
            commands::cmd_list_installed_states,
            commands::cmd_check_app_updates,
            commands::cmd_fetch_mc_versions,
            commands::cmd_fetch_loader_versions,
            commands::cmd_install_mc_runtime,
            commands::cmd_get_social_oauth_url,
            commands::cmd_verify_local_admin,
        ])
        .run(tauri::generate_context!())
        .expect("error while running FatGoats Launcher");
}
