use crate::manifest;
use crate::models::{AppUpdateStatus, DownloadProgress, InstalledPackState, PackEntry};
use crate::paths;
use crate::github_sync;
use futures_util::StreamExt;
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::Write;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

fn installed_state_path(pack_id: &str) -> std::path::PathBuf {
    paths::instance_dir(pack_id).join(".fatgoats-installed.json")
}

pub fn save_installed_state(pack: &PackEntry, file_count: usize) -> Result<(), String> {
    let state = InstalledPackState {
        pack_id: pack.id.clone(),
        version: pack.version.clone(),
        installed_at: chrono::Utc::now().to_rfc3339(),
        github_tag: format!("v{}", pack.version),
        file_count,
    };
    let json = serde_json::to_string_pretty(&state).map_err(|e| e.to_string())?;
    fs::write(installed_state_path(&pack.id), json).map_err(|e| e.to_string())
}

pub fn get_installed_state(pack_id: &str) -> Option<InstalledPackState> {
    fs::read_to_string(installed_state_path(pack_id))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
}

pub fn list_all_installed_states(pack_ids: &[String]) -> Vec<InstalledPackState> {
    pack_ids
        .iter()
        .filter_map(|id| get_installed_state(id))
        .collect()
}

/// Checks every pack/game/app against local installed state, manifest version, and optional GitHub repo.
pub async fn check_all_pack_updates(packs: &[PackEntry]) -> Vec<AppUpdateStatus> {
    let mut results = Vec::with_capacity(packs.len());
    for pack in packs {
        let inst = get_installed_state(&pack.id);
        let installed = inst.is_some();
        let installed_ver = inst
            .as_ref()
            .map(|s| s.version.clone())
            .unwrap_or_default();
        let mut latest_ver = pack.version.clone();
        let mut source = "manifest".to_string();
        let mut release_notes = pack.changelog.clone();

        if !pack.github_repo.trim().is_empty() {
            if let Ok(act) = github_sync::fetch_repo_activity(&pack.github_repo).await {
                if let Some(first) = act.releases.first() {
                    let gh_ver = first
                        .tag_name
                        .trim_start_matches('v')
                        .trim_start_matches('V')
                        .to_string();
                    if !gh_ver.is_empty() && gh_ver != installed_ver {
                        latest_ver = gh_ver;
                        source = "github".to_string();
                        if !first.body.is_empty() {
                            release_notes = first.body.clone();
                        }
                    }
                }
            }
        }

        let update_available = installed && installed_ver != latest_ver;
        if installed && !update_available {
            source = "up-to-date".to_string();
        }
        results.push(AppUpdateStatus {
            pack_id: pack.id.clone(),
            installed,
            installed_version: installed_ver,
            latest_version: latest_ver,
            update_available,
            source,
            release_notes,
        });
    }
    results
}

#[derive(Clone)]
pub struct DownloadController {
    pub paused: Arc<AtomicBool>,
    pub cancelled: Arc<AtomicBool>,
    pub speed_limit_bps: Arc<AtomicU64>,
}

impl Default for DownloadController {
    fn default() -> Self {
        Self {
            paused: Arc::new(AtomicBool::new(false)),
            cancelled: Arc::new(AtomicBool::new(false)),
            speed_limit_bps: Arc::new(AtomicU64::new(0)),
        }
    }
}

impl DownloadController {
    pub fn reset(&self) {
        self.paused.store(false, Ordering::SeqCst);
        self.cancelled.store(false, Ordering::SeqCst);
    }

    pub fn set_paused(&self, paused: bool) {
        self.paused.store(paused, Ordering::SeqCst);
    }

    pub fn cancel(&self) {
        self.cancelled.store(true, Ordering::SeqCst);
        self.paused.store(false, Ordering::SeqCst);
    }

    pub fn set_bandwidth_limit_kbps(&self, kbps: u64) {
        self.speed_limit_bps
            .store(kbps.saturating_mul(1024), Ordering::SeqCst);
    }
}

pub async fn sync_pack_delta(
    app: &AppHandle,
    controller: &DownloadController,
    pack: &PackEntry,
    enabled_optional: &[String],
    safe_mode: bool,
    force_verify_all: bool,
) -> Result<String, String> {
    controller.reset();

    emit_progress(
        app,
        DownloadProgress {
            pack_id: pack.id.clone(),
            status: "checking".into(),
            current_file: String::new(),
            files_completed: 0,
            files_total: pack.files.len(),
            bytes_downloaded: 0,
            bytes_total: 0,
            speed_bps: 0,
            eta_seconds: 0,
            message: "Comparing local files with manifest checksums...".into(),
        },
    );

    let plan = manifest::compute_delta_plan(pack, enabled_optional, safe_mode, force_verify_all)?;

    // Archive/remove deprecated files first so no stale jars remain
    if !plan.to_remove.is_empty() {
        emit_progress(
            app,
            DownloadProgress {
                pack_id: pack.id.clone(),
                status: "cleaning".into(),
                current_file: String::new(),
                files_completed: 0,
                files_total: plan.to_download.len(),
                bytes_downloaded: 0,
                bytes_total: plan.total_download_bytes,
                speed_bps: 0,
                eta_seconds: 0,
                message: format!(
                    "Archiving {} outdated file(s) from previous version...",
                    plan.to_remove.len()
                ),
            },
        );
        manifest::cleanup_deprecated_files(&pack.id, &plan.to_remove)?;
    }

    if plan.to_download.is_empty() {
        let tracked: Vec<String> = pack
            .files
            .iter()
            .filter(|f| {
                if !f.optional {
                    return true;
                }
                if safe_mode && (f.kind == "mod" || f.kind == "shader") {
                    return false;
                }
                enabled_optional.iter().any(|e| e == &f.path)
            })
            .map(|f| manifest::normalize_rel_path(&f.path))
            .collect();
        let _ = manifest::save_tracked_files(&pack.id, &tracked);
        let _ = save_installed_state(pack, tracked.len());

        emit_progress(
            app,
            DownloadProgress {
                pack_id: pack.id.clone(),
                status: "complete".into(),
                current_file: String::new(),
                files_completed: plan.up_to_date,
                files_total: plan.up_to_date,
                bytes_downloaded: 0,
                bytes_total: 0,
                speed_bps: 0,
                eta_seconds: 0,
                message: "All files verified and up to date.".into(),
            },
        );
        return Ok("All files verified and up to date.".into());
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(300))
        .user_agent("FatGoats-Launcher/1.0")
        .build()
        .map_err(|e| e.to_string())?;

    let base_dir = paths::instance_dir(&pack.id);
    let total_files = plan.to_download.len();
    let total_bytes = plan.total_download_bytes;
    let mut cumulative_bytes = 0u64;
    let start_instant = Instant::now();
    let mut window_bytes = 0u64;
    let mut window_start = Instant::now();
    let mut current_speed_bps = 0u64;

    for (idx, file) in plan.to_download.iter().enumerate() {
        if controller.cancelled.load(Ordering::SeqCst) {
            emit_progress(
                app,
                DownloadProgress {
                    pack_id: pack.id.clone(),
                    status: "cancelled".into(),
                    current_file: file.path.clone(),
                    files_completed: idx,
                    files_total: total_files,
                    bytes_downloaded: cumulative_bytes,
                    bytes_total: total_bytes,
                    speed_bps: 0,
                    eta_seconds: 0,
                    message: "Download cancelled.".into(),
                },
            );
            return Err("Download cancelled by user.".into());
        }

        let norm = manifest::normalize_rel_path(&file.path);
        let dest = base_dir.join(&norm);
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let temp_path = dest.with_extension("fgpart");

        let response = client
            .get(&file.url)
            .send()
            .await
            .map_err(|e| format!("Failed downloading {}: {e}", file.path))?;

        if !response.status().is_success() {
            let hint = if response.status() == reqwest::StatusCode::NOT_FOUND {
                " (Check that the repository or release asset is public.)"
            } else {
                ""
            };
            return Err(format!(
                "Download failed for {} (HTTP {}){hint}",
                file.path,
                response.status()
            ));
        }

        let mut out = File::create(&temp_path)
            .map_err(|e| format!("Cannot write {}: {e}", temp_path.display()))?;
        let mut hasher = Sha256::new();
        let mut stream = response.bytes_stream();
        let mut last_emit = Instant::now();

        while let Some(chunk_res) = stream.next().await {
            while controller.paused.load(Ordering::SeqCst) {
                if controller.cancelled.load(Ordering::SeqCst) {
                    let _ = fs::remove_file(&temp_path);
                    return Err("Download cancelled by user.".into());
                }
                emit_progress(
                    app,
                    DownloadProgress {
                        pack_id: pack.id.clone(),
                        status: "paused".into(),
                        current_file: file.path.clone(),
                        files_completed: idx,
                        files_total: total_files,
                        bytes_downloaded: cumulative_bytes,
                        bytes_total: total_bytes,
                        speed_bps: 0,
                        eta_seconds: 0,
                        message: "Paused — click Resume to continue.".into(),
                    },
                );
                tokio::time::sleep(Duration::from_millis(250)).await;
            }

            if controller.cancelled.load(Ordering::SeqCst) {
                let _ = fs::remove_file(&temp_path);
                return Err("Download cancelled by user.".into());
            }

            let chunk = chunk_res.map_err(|e| format!("Stream error: {e}"))?;
            out.write_all(&chunk).map_err(|e| e.to_string())?;
            hasher.update(&chunk);

            let len = chunk.len() as u64;
            cumulative_bytes = cumulative_bytes.saturating_add(len);
            window_bytes = window_bytes.saturating_add(len);

            // Token-bucket bandwidth throttling when configured in Settings
            let limit = controller.speed_limit_bps.load(Ordering::SeqCst);
            if limit > 0 {
                let elapsed = window_start.elapsed().as_secs_f64();
                let expected = window_bytes as f64 / limit as f64;
                if expected > elapsed {
                    let sleep_secs = (expected - elapsed).min(1.0);
                    tokio::time::sleep(Duration::from_secs_f64(sleep_secs)).await;
                }
            }

            if window_start.elapsed() >= Duration::from_millis(400) {
                let secs = window_start.elapsed().as_secs_f64().max(0.001);
                current_speed_bps = (window_bytes as f64 / secs) as u64;
                window_bytes = 0;
                window_start = Instant::now();
            }

            if last_emit.elapsed() >= Duration::from_millis(120) {
                let remaining = total_bytes.saturating_sub(cumulative_bytes);
                let eta = if current_speed_bps > 0 {
                    remaining / current_speed_bps
                } else {
                    0
                };
                emit_progress(
                    app,
                    DownloadProgress {
                        pack_id: pack.id.clone(),
                        status: "downloading".into(),
                        current_file: file.path.clone(),
                        files_completed: idx,
                        files_total: total_files,
                        bytes_downloaded: cumulative_bytes,
                        bytes_total: total_bytes.max(cumulative_bytes),
                        speed_bps: current_speed_bps,
                        eta_seconds: eta,
                        message: format!("Downloading {}", file.path),
                    },
                );
                last_emit = Instant::now();
            }
        }

        out.flush().map_err(|e| e.to_string())?;
        drop(out);

        let actual_hash = hex::encode(hasher.finalize());
        if !file.sha256.trim().is_empty()
            && !actual_hash.eq_ignore_ascii_case(file.sha256.trim())
        {
            let _ = fs::remove_file(&temp_path);
            let msg = format!(
                "SHA-256 mismatch on {}: expected {}, got {}",
                file.path, file.sha256, actual_hash
            );
            emit_progress(
                app,
                DownloadProgress {
                    pack_id: pack.id.clone(),
                    status: "error".into(),
                    current_file: file.path.clone(),
                    files_completed: idx,
                    files_total: total_files,
                    bytes_downloaded: cumulative_bytes,
                    bytes_total: total_bytes,
                    speed_bps: 0,
                    eta_seconds: 0,
                    message: msg.clone(),
                },
            );
            return Err(msg);
        }

        if dest.exists() {
            let _ = fs::remove_file(&dest);
        }
        fs::rename(&temp_path, &dest).map_err(|e| e.to_string())?;

        // Auto-extract zip archive payloads for generic games when marked kind == "archive"
        if file.kind == "archive" && norm.to_lowercase().ends_with(".zip") {
            extract_zip(&dest, &base_dir)?;
        }
    }

    let tracked: Vec<String> = pack
        .files
        .iter()
        .filter(|f| {
            if !f.optional {
                return true;
            }
            if safe_mode && (f.kind == "mod" || f.kind == "shader") {
                return false;
            }
            enabled_optional.iter().any(|e| e == &f.path)
        })
        .map(|f| manifest::normalize_rel_path(&f.path))
        .collect();
    let _ = manifest::save_tracked_files(&pack.id, &tracked);
    let _ = save_installed_state(pack, tracked.len());

    let elapsed_secs = start_instant.elapsed().as_secs_f64().max(0.1);
    let summary = format!(
        "Synced {} file(s) in {:.1}s ({} outdated archived).",
        total_files,
        elapsed_secs,
        plan.to_remove.len()
    );

    emit_progress(
        app,
        DownloadProgress {
            pack_id: pack.id.clone(),
            status: "complete".into(),
            current_file: String::new(),
            files_completed: total_files,
            files_total: total_files,
            bytes_downloaded: cumulative_bytes,
            bytes_total: cumulative_bytes,
            speed_bps: 0,
            eta_seconds: 0,
            message: summary.clone(),
        },
    );

    Ok(summary)
}

pub fn extract_zip(zip_path: &std::path::Path, dest_dir: &std::path::Path) -> Result<(), String> {
    let file = File::open(zip_path).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| e.to_string())?;
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        let Some(rel) = entry.enclosed_name().map(|p| p.to_path_buf()) else {
            continue;
        };
        let out_path = dest_dir.join(rel);
        if entry.is_dir() {
            fs::create_dir_all(&out_path).map_err(|e| e.to_string())?;
        } else {
            if let Some(parent) = out_path.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let mut out = File::create(&out_path).map_err(|e| e.to_string())?;
            std::io::copy(&mut entry, &mut out).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

fn emit_progress(app: &AppHandle, progress: DownloadProgress) {
    let _ = app.emit("download-progress", progress);
}
