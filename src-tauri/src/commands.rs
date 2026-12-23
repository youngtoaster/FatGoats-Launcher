use crate::{
    auth, conflicts, crash, discord_rpc::DiscordRpcState, downloader,
    downloader::DownloadController, github_sync, manifest, minecraft, models::*, paths,
    security, server_ping, system, updater,
};
use std::fs;
use tauri::{AppHandle, Manager, State};

pub struct AppState {
    pub downloads: DownloadController,
    pub discord: DiscordRpcState,
}

#[tauri::command]
pub async fn cmd_fetch_manifest(channel: String) -> Result<LauncherManifest, String> {
    manifest::fetch_manifest(&channel).await
}

#[tauri::command]
pub fn cmd_load_settings() -> LauncherSettings {
    fs::read_to_string(paths::settings_path())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

#[tauri::command]
pub fn cmd_save_settings(
    settings: LauncherSettings,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state
        .downloads
        .set_bandwidth_limit_kbps(settings.bandwidth_limit_kbps);
    state.discord.set_enabled(settings.discord_rpc_enabled);
    let json = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    fs::write(paths::settings_path(), json).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn cmd_detect_system_specs() -> SystemSpecs {
    system::detect_system_specs()
}

#[tauri::command]
pub fn cmd_preflight_check(pack: PackEntry) -> PreFlightReport {
    system::preflight_check(&pack)
}

#[tauri::command]
pub async fn cmd_sync_pack(
    app: AppHandle,
    state: State<'_, AppState>,
    pack: PackEntry,
    enabled_optional: Vec<String>,
    safe_mode: bool,
    force_verify_all: bool,
) -> Result<String, String> {
    downloader::sync_pack_delta(
        &app,
        &state.downloads,
        &pack,
        &enabled_optional,
        safe_mode,
        force_verify_all,
    )
    .await
}

#[tauri::command]
pub fn cmd_pause_download(state: State<'_, AppState>, paused: bool) {
    state.downloads.set_paused(paused);
}

#[tauri::command]
pub fn cmd_cancel_download(state: State<'_, AppState>) {
    state.downloads.cancel();
}

#[tauri::command]
pub async fn cmd_launch_pack(
    app: AppHandle,
    state: State<'_, AppState>,
    pack: PackEntry,
    settings: LauncherSettings,
    account: Option<MinecraftAccount>,
    launch_mode_override: Option<String>,
    safe_mode: bool,
    extra_args: Option<String>,
) -> Result<LaunchOutcome, String> {
    let outcome = minecraft::launch_pack(
        Some(&app),
        &pack,
        &settings,
        account.as_ref(),
        launch_mode_override.as_deref(),
        safe_mode,
        extra_args.as_deref(),
    )
    .await?;

    if outcome.launched {
        let _ = state.discord.update_activity(
            &format!("Playing {}", pack.name),
            "FatGoats Studios Server",
        );
        if settings.tray_on_launch == "minimize" {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.hide();
            }
        } else if settings.tray_on_launch == "close" {
            app.exit(0);
        }
    }

    Ok(outcome)
}

#[tauri::command]
pub async fn cmd_ping_server(address: String, port: u16) -> ServerStatus {
    server_ping::ping_minecraft_server(&address, port).await
}

#[tauri::command]
pub async fn cmd_run_diagnostics(host: String, port: u16) -> NetworkDiagnostics {
    server_ping::run_network_diagnostics(&host, port).await
}

#[tauri::command]
pub fn cmd_scan_conflicts(pack: PackEntry) -> Vec<ConflictIssue> {
    conflicts::scan_mod_conflicts(&pack)
}

#[tauri::command]
pub fn cmd_list_crash_reports(pack_id: String) -> Vec<CrashReportInfo> {
    crash::list_crash_reports(&pack_id)
}

#[tauri::command]
pub fn cmd_list_local_assets(pack_id: String, kind: String) -> Vec<LocalAssetFile> {
    system::list_local_assets(&pack_id, &kind)
}

#[tauri::command]
pub fn cmd_toggle_local_asset(file_path: String, enable: bool) -> Result<String, String> {
    system::toggle_local_asset(&file_path, enable)
}

#[tauri::command]
pub fn cmd_backup_world(pack_id: String, world_name: String) -> Result<String, String> {
    system::backup_world(&pack_id, &world_name)
}

#[tauri::command]
pub fn cmd_open_instance_folder(pack_id: String, subdir: Option<String>) -> Result<(), String> {
    let mut path = paths::instance_dir(&pack_id);
    if let Some(s) = subdir {
        if !s.is_empty() {
            path = path.join(s);
            let _ = fs::create_dir_all(&path);
        }
    }
    system::open_path_in_explorer(&path)
}

#[tauri::command]
pub fn cmd_create_shortcut(pack_id: String, pack_name: String) -> Result<String, String> {
    system::create_desktop_shortcut(&pack_id, &pack_name)
}

#[tauri::command]
pub fn cmd_sync_cloud_options(pack_id: String, push: bool) -> Result<(), String> {
    minecraft::sync_cloud_options(&pack_id, push)
}

#[tauri::command]
pub async fn cmd_ms_start_device_code(client_id: String) -> Result<DeviceCodePrompt, String> {
    auth::start_ms_device_code(&client_id).await
}

#[tauri::command]
pub async fn cmd_ms_poll_device_code(
    client_id: String,
    device_code: String,
) -> Result<Option<MinecraftAccount>, String> {
    auth::poll_ms_device_code(&client_id, &device_code).await
}

#[tauri::command]
pub fn cmd_create_offline_account(username: String) -> MinecraftAccount {
    auth::create_offline_dev_account(&username)
}

#[tauri::command]
pub fn cmd_sign_out_minecraft() -> Result<(), String> {
    auth::sign_out_minecraft()
}

#[tauri::command]
pub fn cmd_discord_set_presence(
    state: State<'_, AppState>,
    details: String,
    status: String,
) -> Result<bool, String> {
    state.discord.update_activity(&details, &status)
}

#[tauri::command]
pub async fn cmd_check_update() -> Result<UpdateInfo, String> {
    updater::check_for_launcher_update().await
}

#[tauri::command]
pub async fn cmd_install_update(
    app: AppHandle,
    download_url: String,
    asset_name: String,
) -> Result<String, String> {
    updater::download_and_install_update(&app, &download_url, &asset_name).await
}

#[tauri::command]
pub async fn cmd_admin_login(
    token: String,
    manifest: LauncherManifest,
) -> Result<AdminSession, String> {
    github_sync::verify_admin_token(&token, &manifest, true).await
}

#[tauri::command]
pub async fn cmd_admin_check_saved_session(
    manifest: LauncherManifest,
) -> Result<Option<AdminSession>, String> {
    let Some(token) = security::get_github_token() else {
        return Ok(None);
    };
    let session = github_sync::verify_admin_token(&token, &manifest, false).await?;
    Ok(Some(session))
}

#[tauri::command]
pub fn cmd_admin_logout() -> Result<(), String> {
    security::clear_github_token()
}

#[tauri::command]
pub async fn cmd_admin_publish_manifest(
    manifest: LauncherManifest,
    channel: String,
    commit_message: String,
) -> Result<String, String> {
    github_sync::publish_manifest_to_github(&manifest, &channel, &commit_message).await
}

#[tauri::command]
pub async fn cmd_admin_upload_asset(
    local_path: String,
    repo_rel_path: String,
    commit_message: String,
) -> Result<String, String> {
    github_sync::upload_asset_to_github(&local_path, &repo_rel_path, &commit_message).await
}

#[tauri::command]
pub async fn cmd_admin_fetch_snapshot(snapshot_path: String) -> Result<LauncherManifest, String> {
    github_sync::fetch_history_snapshot(&snapshot_path).await
}

#[tauri::command]
pub fn cmd_hash_local_file(path: String) -> Result<(String, u64), String> {
    let p = std::path::Path::new(&path);
    let size = fs::metadata(p).map_err(|e| e.to_string())?.len();
    let hash = manifest::sha256_file(p)?;
    Ok((hash, size))
}

#[tauri::command]
pub async fn cmd_submit_feedback(
    webhook_url: String,
    title: String,
    category: String,
    message: String,
    crash_excerpt: Option<String>,
) -> Result<String, String> {
    github_sync::submit_feedback(
        &webhook_url,
        &title,
        &category,
        &message,
        crash_excerpt.as_deref(),
    )
    .await
}

#[tauri::command]
pub fn cmd_launch_external_exe(path: String, args: Vec<String>) -> Result<u32, String> {
    let p = std::path::Path::new(&path);
    if !p.exists() {
        return Err(format!("File not found: {path}"));
    }
    let mut cmd = std::process::Command::new(p);
    if let Some(parent) = p.parent() {
        cmd.current_dir(parent);
    }
    cmd.args(args);
    let child = cmd.spawn().map_err(|e| e.to_string())?;
    Ok(child.id())
}

#[tauri::command]
pub fn cmd_hide_to_tray(app: AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.hide();
    }
}

#[tauri::command]
pub async fn cmd_github_auto_pull(repo_url: String) -> Result<GitHubRepoDetails, String> {
    github_sync::auto_pull_github_repo(&repo_url).await
}

#[tauri::command]
pub async fn cmd_fetch_repo_activity(repo_url: String) -> Result<GitHubRepoActivity, String> {
    github_sync::fetch_repo_activity(&repo_url).await
}

#[tauri::command]
pub fn cmd_list_installed_states(pack_ids: Vec<String>) -> Vec<InstalledPackState> {
    downloader::list_all_installed_states(&pack_ids)
}

#[tauri::command]
pub async fn cmd_check_app_updates(packs: Vec<PackEntry>) -> Vec<AppUpdateStatus> {
    downloader::check_all_pack_updates(&packs).await
}

#[tauri::command]
pub async fn cmd_fetch_mc_versions() -> Result<Vec<String>, String> {
    minecraft::fetch_mc_versions().await
}

#[tauri::command]
pub async fn cmd_fetch_loader_versions(
    loader: String,
    mc_version: String,
) -> Result<LoaderVersionsResult, String> {
    minecraft::fetch_loader_versions(&loader, &mc_version).await
}

#[tauri::command]
pub async fn cmd_install_mc_runtime(
    mc_version: String,
    loader: String,
    loader_version: String,
    java_major: u32,
) -> Result<String, String> {
    let java = minecraft::ensure_portable_java(java_major).await?;
    let jar = minecraft::ensure_minecraft_client_installed_with_progress(
        None,
        "minecraft",
        &mc_version,
        &loader,
        &loader_version,
        Some(&java),
    )
    .await?;
    Ok(format!(
        "Installed Java {} ({}) and Minecraft {} ({} {}) at {}",
        java_major,
        java.display(),
        mc_version,
        loader,
        loader_version,
        jar.display()
    ))
}

#[tauri::command]
pub fn cmd_get_social_oauth_url(provider: String, client_id: String) -> Result<String, String> {
    auth::build_social_oauth_url(&provider, &client_id)
}

/// Verifies local Admin Studio UI gate credentials using a precomputed salted SHA-256 digest.
#[tauri::command]
pub fn cmd_verify_local_admin(username: String, password: String) -> bool {
    use sha2::{Digest, Sha256};
    const EXPECTED_HASH: &str = "d2b27c28ce89cdcb6d7e7ab06d821d86122fb10c4a7e91961fa595538030847c";
    let mut hasher = Sha256::new();
    hasher.update(format!("fg-admin-v1:{}:{}", username.trim().to_lowercase(), password.trim()));
    hex::encode(hasher.finalize()) == EXPECTED_HASH
}
