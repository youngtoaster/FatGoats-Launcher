use crate::models::{
    DeltaPlan, LauncherManifest, PackEntry, BETA_MANIFEST_URL, STABLE_MANIFEST_URL,
};
use crate::paths;
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};

pub fn manifest_url_for_channel(channel: &str) -> &'static str {
    if channel.eq_ignore_ascii_case("beta") {
        BETA_MANIFEST_URL
    } else {
        STABLE_MANIFEST_URL
    }
}

pub fn cached_manifest_path(channel: &str) -> PathBuf {
    let name = if channel.eq_ignore_ascii_case("beta") {
        "manifest-beta.json"
    } else {
        "manifest.json"
    };
    paths::cache_dir().join(name)
}

pub async fn fetch_manifest(channel: &str) -> Result<LauncherManifest, String> {
    let url = format!(
        "{}?t={}",
        manifest_url_for_channel(channel),
        chrono::Utc::now().timestamp()
    );
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(12))
        .user_agent("FatGoats-Launcher/1.0")
        .build()
        .map_err(|e| e.to_string())?;

    match client.get(&url).send().await {
        Ok(resp) if resp.status().is_success() => {
            let text = resp.text().await.map_err(|e| e.to_string())?;
            let parsed: LauncherManifest =
                serde_json::from_str(&text).map_err(|e| format!("Invalid manifest JSON: {e}"))?;
            let _ = fs::write(cached_manifest_path(channel), &text);
            Ok(parsed)
        }
        Ok(resp) => {
            // Try cache fallback if remote returns 404/5xx
            load_cached_manifest(channel).ok_or_else(|| {
                format!(
                    "Remote manifest returned HTTP {} and no cached copy exists",
                    resp.status()
                )
            })
        }
        Err(err) => load_cached_manifest(channel)
            .ok_or_else(|| format!("Failed to reach manifest endpoint: {err}")),
    }
}

pub fn load_cached_manifest(channel: &str) -> Option<LauncherManifest> {
    let raw = fs::read_to_string(cached_manifest_path(channel)).ok()?;
    serde_json::from_str(&raw).ok()
}

pub fn sha256_file(path: &Path) -> Result<String, String> {
    let mut file = File::open(path).map_err(|e| format!("Cannot open {}: {e}", path.display()))?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    loop {
        let n = file.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex::encode(hasher.finalize()))
}

pub fn compute_delta_plan(
    pack: &PackEntry,
    enabled_optional: &[String],
    safe_mode: bool,
    force_verify_all: bool,
) -> Result<DeltaPlan, String> {
    let base_dir = paths::instance_dir(&pack.id);
    let optional_set: HashSet<&str> = enabled_optional.iter().map(|s| s.as_str()).collect();

    let mut active_paths: HashSet<String> = HashSet::new();
    let mut to_download = Vec::new();
    let mut up_to_date = 0usize;
    let mut total_download_bytes = 0u64;

    for file in &pack.files {
        let norm = normalize_rel_path(&file.path);
        if file.optional {
            if safe_mode && (file.kind == "mod" || file.kind == "shader") {
                continue;
            }
            if !optional_set.contains(file.path.as_str())
                && !optional_set.contains(norm.as_str())
            {
                continue;
            }
        }
        active_paths.insert(norm.clone());

        let target = base_dir.join(&norm);
        let needs_download = if !target.exists() {
            true
        } else {
            let meta = fs::metadata(&target).map_err(|e| e.to_string())?;
            if file.size > 0 && meta.len() != file.size {
                true
            } else if force_verify_all || !file.sha256.trim().is_empty() {
                let local_hash = sha256_file(&target)?;
                !local_hash.eq_ignore_ascii_case(file.sha256.trim())
            } else {
                false
            }
        };

        if needs_download {
            total_download_bytes = total_download_bytes.saturating_add(file.size);
            to_download.push(file.clone());
        } else {
            up_to_date += 1;
        }
    }

    // Track previously managed files so deprecated JARs / assets are cleaned automatically.
    let prev_tracked = load_tracked_files(&pack.id);
    let mut to_remove: Vec<String> = Vec::new();
    for old in prev_tracked {
        let norm = normalize_rel_path(&old);
        if !active_paths.contains(&norm) && base_dir.join(&norm).exists() {
            to_remove.push(norm);
        }
    }

    // Also catch any orphaned versioned jar inside mods/ when a pack removes an old version
    // of a previously tracked mod (already handled by prev_tracked).
    Ok(DeltaPlan {
        pack_id: pack.id.clone(),
        to_download,
        to_remove,
        up_to_date,
        total_download_bytes,
    })
}

pub fn cleanup_deprecated_files(pack_id: &str, to_remove: &[String]) -> Result<usize, String> {
    let base_dir = paths::instance_dir(pack_id);
    let archive_base = paths::archive_dir(pack_id);
    let stamp = chrono::Utc::now().format("%Y%m%d-%H%M%S").to_string();
    let mut removed = 0usize;

    for rel in to_remove {
        let norm = normalize_rel_path(rel);
        let src = base_dir.join(&norm);
        if !src.exists() {
            continue;
        }
        let dest = archive_base.join(&stamp).join(&norm);
        if let Some(parent) = dest.parent() {
            let _ = fs::create_dir_all(parent);
        }
        if fs::rename(&src, &dest).is_err() {
            let _ = fs::copy(&src, &dest);
            let _ = fs::remove_file(&src);
        }
        removed += 1;
    }

    Ok(removed)
}

pub fn save_tracked_files(pack_id: &str, files: &[String]) -> Result<(), String> {
    let json = serde_json::to_string_pretty(files).map_err(|e| e.to_string())?;
    fs::write(paths::tracked_files_path(pack_id), json).map_err(|e| e.to_string())
}

pub fn load_tracked_files(pack_id: &str) -> Vec<String> {
    fs::read_to_string(paths::tracked_files_path(pack_id))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

pub fn normalize_rel_path(raw: &str) -> String {
    raw.replace('\\', "/")
        .split('/')
        .filter(|seg| !seg.is_empty() && *seg != "." && *seg != "..")
        .collect::<Vec<_>>()
        .join("/")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_paths_safely() {
        assert_eq!(
            normalize_rel_path("mods\\..\\mods/fatgoats.jar"),
            "mods/mods/fatgoats.jar"
        );
        assert_eq!(normalize_rel_path("./config/tcg.toml"), "config/tcg.toml");
    }

    #[test]
    fn selects_correct_channel_url() {
        assert!(manifest_url_for_channel("beta").ends_with("manifest-beta.json"));
        assert!(manifest_url_for_channel("stable").ends_with("manifest.json"));
    }
}
