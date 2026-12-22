use crate::models::{LAUNCHER_VERSION, REPO_NAME, REPO_OWNER, UpdateInfo};
use crate::paths;
use futures_util::StreamExt;
use semver::Version;
use std::fs::File;
use std::io::Write;
use tauri::{AppHandle, Emitter};

pub async fn check_for_launcher_update() -> Result<UpdateInfo, String> {
    let api_url =
        format!("https://api.github.com/repos/{REPO_OWNER}/{REPO_NAME}/releases/latest");
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .user_agent("FatGoats-Launcher/1.0")
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(&api_url)
        .send()
        .await
        .map_err(|e| format!("Update check failed: {e}"))?;

    if resp.status() == reqwest::StatusCode::NOT_FOUND {
        return Ok(UpdateInfo {
            current_version: LAUNCHER_VERSION.to_string(),
            latest_version: LAUNCHER_VERSION.to_string(),
            update_available: false,
            release_name: "Up to date".into(),
            release_notes: "No published GitHub Releases yet.".into(),
            download_url: None,
            asset_name: None,
            asset_size: 0,
            html_url: format!("https://github.com/{REPO_OWNER}/{REPO_NAME}/releases"),
        });
    }

    if !resp.status().is_success() {
        return Err(format!("GitHub Releases API returned HTTP {}", resp.status()));
    }

    let val: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    let tag = val["tag_name"].as_str().unwrap_or(LAUNCHER_VERSION);
    let latest_clean = tag.trim_start_matches('v').trim_start_matches('V');

    let cur_v = Version::parse(LAUNCHER_VERSION).unwrap_or(Version::new(1, 0, 0));
    let lat_v = Version::parse(latest_clean).unwrap_or_else(|_| cur_v.clone());

    let mut download_url = None;
    let mut asset_name = None;
    let mut asset_size = 0u64;

    if let Some(assets) = val["assets"].as_array() {
        // Prefer NSIS setup installer .exe
        let picked = assets
            .iter()
            .find(|a| {
                let n = a["name"].as_str().unwrap_or("").to_lowercase();
                n.ends_with(".exe") && n.contains("setup")
            })
            .or_else(|| {
                assets.iter().find(|a| {
                    a["name"]
                        .as_str()
                        .unwrap_or("")
                        .to_lowercase()
                        .ends_with(".exe")
                })
            });

        if let Some(a) = picked {
            download_url = a["browser_download_url"].as_str().map(String::from);
            asset_name = a["name"].as_str().map(String::from);
            asset_size = a["size"].as_u64().unwrap_or(0);
        }
    }

    Ok(UpdateInfo {
        current_version: LAUNCHER_VERSION.to_string(),
        latest_version: latest_clean.to_string(),
        update_available: lat_v > cur_v,
        release_name: val["name"].as_str().unwrap_or(tag).to_string(),
        release_notes: val["body"].as_str().unwrap_or("").to_string(),
        download_url,
        asset_name,
        asset_size,
        html_url: val["html_url"]
            .as_str()
            .unwrap_or(&format!(
                "https://github.com/{REPO_OWNER}/{REPO_NAME}/releases/latest"
            ))
            .to_string(),
    })
}

pub async fn download_and_install_update(
    app: &AppHandle,
    download_url: &str,
    asset_name: &str,
) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(300))
        .user_agent("FatGoats-Launcher/1.0")
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(download_url)
        .send()
        .await
        .map_err(|e| format!("Failed downloading update: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Installer download returned HTTP {}", resp.status()));
    }

    let total = resp.content_length().unwrap_or(0);
    let dest = paths::cache_dir().join(asset_name);
    let mut file = File::create(&dest).map_err(|e| e.to_string())?;
    let mut stream = resp.bytes_stream();
    let mut downloaded = 0u64;

    while let Some(chunk) = stream.next().await {
        let b = chunk.map_err(|e| e.to_string())?;
        file.write_all(&b).map_err(|e| e.to_string())?;
        downloaded = downloaded.saturating_add(b.len() as u64);
        let pct = if total > 0 {
            ((downloaded as f64 / total as f64) * 100.0).min(100.0)
        } else {
            0.0
        };
        let _ = app.emit("updater-progress", serde_json::json!({
            "downloaded": downloaded,
            "total": total,
            "percent": pct
        }));
    }
    drop(file);

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new(&dest)
            .spawn()
            .map_err(|e| format!("Failed launching installer: {e}"))?;
        app.exit(0);
    }

    Ok(dest.to_string_lossy().to_string())
}
