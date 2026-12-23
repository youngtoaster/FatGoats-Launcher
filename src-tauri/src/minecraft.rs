use crate::downloader::extract_zip;
use crate::models::{
    DownloadProgress, LaunchOutcome, LauncherSettings, LoaderVersionsResult, MinecraftAccount,
    PackEntry,
};
use crate::paths;
use crate::security;
use futures_util::stream::{self, StreamExt};
use std::collections::HashSet;
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Emitter};

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn emit_status(
    app: Option<&AppHandle>,
    pack_id: &str,
    status: &str,
    current_file: &str,
    done: usize,
    total: usize,
    message: &str,
) {
    if let Some(handle) = app {
        let _ = handle.emit(
            "download-progress",
            DownloadProgress {
                pack_id: pack_id.to_string(),
                status: status.to_string(),
                current_file: current_file.to_string(),
                files_completed: done,
                files_total: total.max(1),
                bytes_downloaded: done as u64,
                bytes_total: total.max(1) as u64,
                speed_bps: 0,
                eta_seconds: 0,
                message: message.to_string(),
            },
        );
    }
}

/// Fetch official Minecraft release versions from Mojang's version_manifest_v2.json.
pub async fn fetch_mc_versions() -> Result<Vec<String>, String> {
    let client = http_client(15)?;
    let val: serde_json::Value = client
        .get("https://launchermeta.mojang.com/mc/game/version_manifest_v2.json")
        .send()
        .await
        .map_err(|e| format!("Failed fetching Minecraft versions: {e}"))?
        .json()
        .await
        .map_err(|e| e.to_string())?;

    let versions: Vec<String> = val["versions"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter(|v| v["type"].as_str() == Some("release"))
                .filter_map(|v| v["id"].as_str().map(String::from))
                .take(45)
                .collect()
        })
        .unwrap_or_default();
    Ok(versions)
}

/// Fetch loader versions dynamically from Fabric Meta, Quilt Meta, Forge Promotions, or NeoForge Maven.
pub async fn fetch_loader_versions(
    loader: &str,
    mc_version: &str,
) -> Result<LoaderVersionsResult, String> {
    let client = http_client(15)?;
    let low = loader.to_lowercase();
    let versions: Vec<String> = match low.as_str() {
        "fabric" => {
            let url = format!("https://meta.fabricmc.net/v2/versions/loader/{mc_version}");
            let arr: Vec<serde_json::Value> = client
                .get(&url)
                .send()
                .await
                .map_err(|e| e.to_string())?
                .json()
                .await
                .unwrap_or_default();
            arr.iter()
                .filter_map(|v| v["loader"]["version"].as_str().map(String::from))
                .take(25)
                .collect()
        }
        "quilt" => {
            let url = format!("https://meta.quiltmc.org/v3/versions/loader/{mc_version}");
            let arr: Vec<serde_json::Value> = client
                .get(&url)
                .send()
                .await
                .map_err(|e| e.to_string())?
                .json()
                .await
                .unwrap_or_default();
            arr.iter()
                .filter_map(|v| v["loader"]["version"].as_str().map(String::from))
                .take(25)
                .collect()
        }
        "forge" => {
            let val: serde_json::Value = client
                .get("https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json")
                .send()
                .await
                .map_err(|e| e.to_string())?
                .json()
                .await
                .unwrap_or_default();
            let mut list = Vec::new();
            if let Some(promos) = val["promos"].as_object() {
                for key in [
                    format!("{mc_version}-recommended"),
                    format!("{mc_version}-latest"),
                ] {
                    if let Some(v) = promos.get(&key).and_then(|x| x.as_str()) {
                        let s = v.to_string();
                        if !list.contains(&s) {
                            list.push(s);
                        }
                    }
                }
            }
            if list.is_empty() && mc_version == "1.20.1" {
                list.push("47.3.0".to_string());
                list.push("47.2.20".to_string());
            }
            list
        }
        "neoforge" => vec![
            "21.1.77".to_string(),
            "21.0.167".to_string(),
            "20.4.237".to_string(),
        ],
        _ => vec!["vanilla".to_string()],
    };

    Ok(LoaderVersionsResult {
        loader: low,
        mc_version: mc_version.to_string(),
        versions,
    })
}

/// Locate an already-installed portable Temurin JRE or download it automatically from Adoptium.
pub async fn ensure_portable_java(java_major: u32) -> Result<PathBuf, String> {
    let runtime_root = paths::runtimes_dir().join(format!("temurin-{java_major}"));
    if let Some(found) = find_javaw(&runtime_root) {
        return Ok(found);
    }

    if let Ok(home) = std::env::var("JAVA_HOME") {
        let candidate = PathBuf::from(home).join("bin").join("javaw.exe");
        if candidate.exists() && check_java_major(&candidate) == Some(java_major) {
            return Ok(candidate);
        }
    }

    let url = format!(
        "https://api.adoptium.net/v3/binary/latest/{java_major}/ga/windows/x64/jre/hotspot/normal/eclipse"
    );
    fs::create_dir_all(&runtime_root).map_err(|e| e.to_string())?;
    let zip_path = runtime_root.join(format!("temurin-{java_major}.zip"));

    let client = http_client(300)?;
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Failed downloading Java {java_major}: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!(
            "Adoptium returned HTTP {} for Java {java_major}",
            resp.status()
        ));
    }

    let bytes = resp.bytes().await.map_err(|e| e.to_string())?;
    let mut file = File::create(&zip_path).map_err(|e| e.to_string())?;
    file.write_all(&bytes).map_err(|e| e.to_string())?;
    drop(file);

    extract_zip(&zip_path, &runtime_root)?;
    let _ = fs::remove_file(&zip_path);

    find_javaw(&runtime_root)
        .ok_or_else(|| format!("Java {java_major} extracted but javaw.exe was not found."))
}

/// Ensures Minecraft client JAR, version JSON, loader installation (Forge/NeoForge/Fabric/Quilt),
/// all Maven libraries, natives, and Mojang asset objects are downloaded into `minecraft-shared/`.
pub async fn ensure_minecraft_client_installed(
    mc_version: &str,
    loader: &str,
    loader_version: &str,
) -> Result<PathBuf, String> {
    ensure_minecraft_client_installed_with_progress(None, "minecraft", mc_version, loader, loader_version, None).await
}

pub async fn ensure_minecraft_client_installed_with_progress(
    app: Option<&AppHandle>,
    pack_id: &str,
    mc_version: &str,
    loader: &str,
    loader_version: &str,
    javaw_path: Option<&Path>,
) -> Result<PathBuf, String> {
    let mc_root = paths::mc_shared_dir();
    let ver_dir = mc_root.join("versions").join(mc_version);
    fs::create_dir_all(&ver_dir).map_err(|e| e.to_string())?;
    let client_jar = ver_dir.join(format!("{mc_version}.jar"));
    let vanilla_json_path = ver_dir.join(format!("{mc_version}.json"));

    let client = http_client(180)?;

    // 1. Download Mojang version JSON & client JAR
    if !client_jar.exists() || !vanilla_json_path.exists() {
        emit_status(app, pack_id, "downloading", &format!("{mc_version}.jar"), 1, 5, &format!("Downloading Minecraft {mc_version}..."));
        let manifest: serde_json::Value = client
            .get("https://launchermeta.mojang.com/mc/game/version_manifest_v2.json")
            .send()
            .await
            .map_err(|e| format!("Failed downloading Mojang manifest: {e}"))?
            .json()
            .await
            .map_err(|e| e.to_string())?;

        let meta_url = manifest["versions"]
            .as_array()
            .and_then(|arr| arr.iter().find(|v| v["id"].as_str() == Some(mc_version)))
            .and_then(|v| v["url"].as_str())
            .ok_or_else(|| format!("Minecraft version '{mc_version}' was not found on Mojang servers."))?;

        let ver_json_text = client
            .get(meta_url)
            .send()
            .await
            .map_err(|e| e.to_string())?
            .text()
            .await
            .map_err(|e| e.to_string())?;
        fs::write(&vanilla_json_path, &ver_json_text).map_err(|e| e.to_string())?;

        let ver_val: serde_json::Value =
            serde_json::from_str(&ver_json_text).map_err(|e| e.to_string())?;
        if let Some(jar_url) = ver_val.pointer("/downloads/client/url").and_then(|v| v.as_str()) {
            download_bytes_to_file(&client, jar_url, &client_jar).await?;
        }
    }

    let vanilla_json: serde_json::Value = serde_json::from_str(
        &fs::read_to_string(&vanilla_json_path).map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())?;

    // 2. Download Mojang libraries for vanilla base
    emit_status(app, pack_id, "downloading", "Minecraft libraries", 2, 5, "Syncing Minecraft libraries...");
    let libs_dir = mc_root.join("libraries");
    fs::create_dir_all(&libs_dir).map_err(|e| e.to_string())?;
    download_libraries(&client, &vanilla_json, &libs_dir, app, pack_id).await?;

    // 3. Download asset index & missing asset objects (concurrently!)
    emit_status(app, pack_id, "downloading", "Sound & language assets", 3, 5, "Syncing Minecraft assets...");
    download_assets(&client, &vanilla_json, &mc_root.join("assets"), app, pack_id).await?;

    // 4. Install Mod Loader (Forge, NeoForge, Fabric, or Quilt)
    let low_loader = loader.to_lowercase();
    if low_loader == "forge" || low_loader == "neoforge" {
        let profile_dir = mc_root
            .join("versions")
            .join(format!("{mc_version}-{low_loader}-{loader_version}"));
        fs::create_dir_all(&profile_dir).map_err(|e| e.to_string())?;
        let version_json_file = profile_dir.join(format!("{mc_version}-{low_loader}-{loader_version}.json"));

        // Some NeoForge versions name the folder `neoforge-<ver>`
        let alt_json = mc_root
            .join("versions")
            .join(format!("neoforge-{loader_version}"))
            .join(format!("neoforge-{loader_version}.json"));

        if !version_json_file.exists() && !alt_json.exists() {
            let java_exe = javaw_path
                .map(|p| p.with_file_name("java.exe"))
                .ok_or("Java runtime required to run modloader installer.")?;

            let installer_url = if low_loader == "forge" {
                format!(
                    "https://maven.minecraftforge.net/net/minecraftforge/forge/{mc_version}-{loader_version}/forge-{mc_version}-{loader_version}-installer.jar"
                )
            } else {
                format!(
                    "https://maven.neoforged.net/releases/net/neoforged/neoforge/{loader_version}/neoforge-{loader_version}-installer.jar"
                )
            };
            let installer_jar = profile_dir.join(format!("{low_loader}-{mc_version}-{loader_version}-installer.jar"));

            if !installer_jar.exists() {
                emit_status(app, pack_id, "downloading", &format!("{low_loader} installer"), 4, 5, &format!("Downloading {low_loader} {loader_version} installer..."));
                download_bytes_to_file(&client, &installer_url, &installer_jar).await?;
            }

            // Forge/NeoForge headless installer expects launcher_profiles.json in target root
            let profiles_json = mc_root.join("launcher_profiles.json");
            if !profiles_json.exists() {
                let _ = fs::write(&profiles_json, r#"{"profiles":{}}"#);
            }

            emit_status(app, pack_id, "verifying", "Installing mod loader...", 4, 5, "Installing mod loader...");
            let mut installer_cmd = Command::new(&java_exe);
            installer_cmd
                .current_dir(&mc_root)
                .args([
                    "-jar",
                    &installer_jar.to_string_lossy(),
                    "--installClient",
                    &mc_root.to_string_lossy(),
                ]);
            #[cfg(target_os = "windows")]
            {
                use std::os::windows::process::CommandExt;
                installer_cmd.creation_flags(CREATE_NO_WINDOW);
            }
            let output = installer_cmd
                .output()
                .map_err(|e| format!("Failed starting {low_loader} installer: {e}"))?;

            if !output.status.success() {
                let stderr = String::from_utf8_lossy(&output.stderr);
                let stdout = String::from_utf8_lossy(&output.stdout);
                let tail: String = format!("{stdout}\n{stderr}")
                    .lines()
                    .rev()
                    .take(12)
                    .collect::<Vec<_>>()
                    .into_iter()
                    .rev()
                    .collect::<Vec<_>>()
                    .join("\n");
                return Err(format!("{low_loader} installer failed:\n{tail}"));
            }
        }
    } else if (low_loader == "fabric" || low_loader == "quilt") && !loader_version.is_empty() {
        let profile_dir = mc_root
            .join("versions")
            .join(format!("{mc_version}-{low_loader}-{loader_version}"));
        fs::create_dir_all(&profile_dir).map_err(|e| e.to_string())?;
        let profile_path = profile_dir.join(format!("{mc_version}-{low_loader}-{loader_version}.json"));
        if !profile_path.exists() {
            let url = if low_loader == "fabric" {
                format!(
                    "https://meta.fabricmc.net/v2/versions/loader/{mc_version}/{loader_version}/profile/json"
                )
            } else {
                format!(
                    "https://meta.quiltmc.org/v3/versions/loader/{mc_version}/{loader_version}/profile/json"
                )
            };
            let txt = client
                .get(&url)
                .send()
                .await
                .map_err(|e| format!("Failed fetching {low_loader} profile: {e}"))?
                .text()
                .await
                .map_err(|e| e.to_string())?;
            fs::write(&profile_path, &txt).map_err(|e| e.to_string())?;
        }
        if let Ok(raw) = fs::read_to_string(&profile_path) {
            if let Ok(loader_json) = serde_json::from_str::<serde_json::Value>(&raw) {
                download_libraries(&client, &loader_json, &libs_dir, app, pack_id).await?;
            }
        }
    }

    emit_status(app, pack_id, "complete", "Minecraft ready", 5, 5, "Minecraft runtime and loader ready.");
    Ok(client_jar)
}

async fn download_libraries(
    client: &reqwest::Client,
    version_json: &serde_json::Value,
    libs_dir: &Path,
    _app: Option<&AppHandle>,
    _pack_id: &str,
) -> Result<(), String> {
    let Some(libs) = version_json.get("libraries").and_then(|v| v.as_array()) else {
        return Ok(());
    };

    let mut tasks: Vec<(String, PathBuf)> = Vec::new();
    for lib in libs {
        if !library_allowed_on_windows(lib) {
            continue;
        }
        if let Some(artifact) = lib.pointer("/downloads/artifact") {
            let path_rel = artifact["path"].as_str().unwrap_or("");
            let url = artifact["url"].as_str().unwrap_or("");
            if !path_rel.is_empty() && !url.is_empty() {
                let dest = libs_dir.join(path_rel);
                if !dest.exists() {
                    tasks.push((url.to_string(), dest));
                }
            }
        } else if let Some(name) = lib.get("name").and_then(|v| v.as_str()) {
            // Fabric / Quilt / Forge maven shorthand: group:artifact:version
            let base_url = lib
                .get("url")
                .and_then(|v| v.as_str())
                .unwrap_or("https://libraries.minecraft.net/");
            if let Some(rel) = maven_to_path(name) {
                let dest = libs_dir.join(&rel);
                if !dest.exists() {
                    let sep = if base_url.ends_with('/') { "" } else { "/" };
                    tasks.push((format!("{base_url}{sep}{rel}"), dest));
                }
            }
        }

        // Also download windows native classifiers if present (older MC versions)
        if let Some(native_win) = lib.pointer("/downloads/classifiers/natives-windows") {
            let path_rel = native_win["path"].as_str().unwrap_or("");
            let url = native_win["url"].as_str().unwrap_or("");
            if !path_rel.is_empty() && !url.is_empty() {
                let dest = libs_dir.join(path_rel);
                if !dest.exists() {
                    tasks.push((url.to_string(), dest));
                }
            }
        }
    }

    if tasks.is_empty() {
        return Ok(());
    }

    let results: Vec<Result<(), String>> = stream::iter(tasks)
        .map(|(url, dest)| {
            let c = client.clone();
            async move {
                if let Some(parent) = dest.parent() {
                    let _ = fs::create_dir_all(parent);
                }
                download_bytes_to_file(&c, &url, &dest).await
            }
        })
        .buffer_unordered(12)
        .collect()
        .await;

    for r in results {
        r?;
    }
    Ok(())
}

async fn download_assets(
    client: &reqwest::Client,
    vanilla_json: &serde_json::Value,
    assets_root: &Path,
    app: Option<&AppHandle>,
    pack_id: &str,
) -> Result<(), String> {
    let Some(idx_meta) = vanilla_json.get("assetIndex") else {
        return Ok(());
    };
    let idx_id = idx_meta["id"].as_str().unwrap_or("legacy");
    let idx_url = idx_meta["url"].as_str().unwrap_or("");
    if idx_url.is_empty() {
        return Ok(());
    }

    let indexes_dir = assets_root.join("indexes");
    let objects_dir = assets_root.join("objects");
    fs::create_dir_all(&indexes_dir).map_err(|e| e.to_string())?;
    fs::create_dir_all(&objects_dir).map_err(|e| e.to_string())?;

    let idx_path = indexes_dir.join(format!("{idx_id}.json"));
    if !idx_path.exists() {
        download_bytes_to_file(client, idx_url, &idx_path).await?;
    }

    let idx_val: serde_json::Value = serde_json::from_str(
        &fs::read_to_string(&idx_path).map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())?;

    let Some(objects) = idx_val.get("objects").and_then(|v| v.as_object()) else {
        return Ok(());
    };

    let mut missing: Vec<(String, PathBuf)> = Vec::new();
    let mut seen_hashes = HashSet::new();
    for obj in objects.values() {
        let hash = obj["hash"].as_str().unwrap_or("");
        if hash.len() < 2 || !seen_hashes.insert(hash.to_string()) {
            continue;
        }
        let prefix = &hash[..2];
        let dest = objects_dir.join(prefix).join(hash);
        if !dest.exists() {
            let url = format!("https://resources.download.minecraft.net/{prefix}/{hash}");
            missing.push((url, dest));
        }
    }

    if missing.is_empty() {
        return Ok(());
    }

    let total = missing.len();
    emit_status(
        app,
        pack_id,
        "downloading",
        &format!("{total} Minecraft assets"),
        0,
        total,
        &format!("Downloading {total} game sound & resource assets (one-time)..."),
    );

    let mut done = 0usize;
    let mut futs = stream::iter(missing)
        .map(|(url, dest)| {
            let c = client.clone();
            async move {
                if let Some(parent) = dest.parent() {
                    let _ = fs::create_dir_all(parent);
                }
                let _ = download_bytes_to_file(&c, &url, &dest).await;
            }
        })
        .buffer_unordered(20);

    while futs.next().await.is_some() {
        done += 1;
        if done % 100 == 0 || done == total {
            emit_status(
                app,
                pack_id,
                "downloading",
                "Minecraft assets",
                done,
                total,
                &format!("Downloading Minecraft assets ({done}/{total})..."),
            );
        }
    }
    Ok(())
}

/// Resolves the loader version JSON + parent vanilla JSON and launches the real Minecraft JVM.
pub async fn launch_pack(
    app: Option<&AppHandle>,
    pack: &PackEntry,
    settings: &LauncherSettings,
    account: Option<&MinecraftAccount>,
    launch_mode_override: Option<&str>,
    safe_mode: bool,
    extra_args: Option<&str>,
) -> Result<LaunchOutcome, String> {
    let instance = paths::instance_dir(&pack.id);

    if pack.kind == "generic" || pack.kind == "game" || pack.kind == "app" {
        let Some(cfg) = &pack.generic else {
            return Err("Executable config missing from manifest.".into());
        };
        let exe_path = instance.join(&cfg.executable);
        if !exe_path.exists() {
            return Err(format!(
                "Executable '{}' is not downloaded yet. Click Install / Verify first.",
                cfg.executable
            ));
        }
        let work_dir = if cfg.working_dir.trim().is_empty() {
            instance.clone()
        } else {
            instance.join(&cfg.working_dir)
        };
        let mut cmd = Command::new(&exe_path);
        cmd.current_dir(&work_dir);
        cmd.args(&cfg.args);
        if let Some(extra) = extra_args {
            cmd.args(extra.split_whitespace());
        }
        let child = cmd
            .spawn()
            .map_err(|e| format!("Failed to start {}: {e}", cfg.executable))?;
        return Ok(LaunchOutcome {
            launched: true,
            pid: Some(child.id()),
            command_preview: format!("{} {}", exe_path.display(), cfg.args.join(" ")),
            message: format!("Launched {}", pack.name),
            java_path: None,
        });
    }

    let Some(mc) = &pack.minecraft else {
        return Err("Minecraft config missing from manifest.".into());
    };

    if settings.cloud_keybind_sync {
        let _ = sync_cloud_options(&pack.id, false);
    }

    for sub in [
        "mods",
        "config",
        "resourcepacks",
        "shaderpacks",
        "saves",
        "screenshots",
        "logs",
        "crash-reports",
    ] {
        let _ = fs::create_dir_all(instance.join(sub));
    }

    let javaw = ensure_portable_java(mc.java_major).await?;
    let client_jar = ensure_minecraft_client_installed_with_progress(
        app,
        &pack.id,
        &mc.mc_version,
        &mc.loader,
        &mc.loader_version,
        Some(&javaw),
    )
    .await?;

    let mc_root = paths::mc_shared_dir();
    let vanilla_json_path = mc_root
        .join("versions")
        .join(&mc.mc_version)
        .join(format!("{}.json", mc.mc_version));
    let vanilla_json: serde_json::Value = serde_json::from_str(
        &fs::read_to_string(&vanilla_json_path).map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())?;

    let low_loader = mc.loader.to_lowercase();
    let loader_json_path_primary = mc_root
        .join("versions")
        .join(format!("{}-{}-{}", mc.mc_version, low_loader, mc.loader_version))
        .join(format!("{}-{}-{}.json", mc.mc_version, low_loader, mc.loader_version));
    let loader_json_path_neo = mc_root
        .join("versions")
        .join(format!("neoforge-{}", mc.loader_version))
        .join(format!("neoforge-{}.json", mc.loader_version));

    let loader_json: Option<serde_json::Value> = if low_loader == "vanilla" {
        None
    } else if loader_json_path_primary.exists() {
        fs::read_to_string(&loader_json_path_primary)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
    } else if loader_json_path_neo.exists() {
        fs::read_to_string(&loader_json_path_neo)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
    } else {
        None
    };

    if low_loader != "vanilla" && loader_json.is_none() {
        return Err(format!(
            "Modloader profile JSON for {} {} was not generated. Click Verify/Repair and try again.",
            mc.loader, mc.loader_version
        ));
    }

    let version_name = loader_json
        .as_ref()
        .and_then(|j| j["id"].as_str())
        .unwrap_or(&mc.mc_version)
        .to_string();

    let main_class = loader_json
        .as_ref()
        .and_then(|j| j["mainClass"].as_str())
        .or_else(|| vanilla_json["mainClass"].as_str())
        .unwrap_or("net.minecraft.client.main.Main")
        .to_string();

    let asset_index = vanilla_json
        .pointer("/assetIndex/id")
        .and_then(|v| v.as_str())
        .unwrap_or(&mc.mc_version)
        .to_string();

    let libs_dir = mc_root.join("libraries");
    let natives_dir = mc_root.join("natives").join(&version_name);
    fs::create_dir_all(&natives_dir).map_err(|e| e.to_string())?;

    // Collect deduplicated classpath from both loader & vanilla JSONs
    let mut cp_entries: Vec<String> = Vec::new();
    let mut cp_seen: HashSet<String> = HashSet::new();
    for source in [loader_json.as_ref(), Some(&vanilla_json)].into_iter().flatten() {
        if let Some(libs) = source.get("libraries").and_then(|v| v.as_array()) {
            for lib in libs {
                if !library_allowed_on_windows(lib) {
                    continue;
                }
                if let Some(path_rel) = lib.pointer("/downloads/artifact/path").and_then(|v| v.as_str()) {
                    let full = libs_dir.join(path_rel);
                    if full.exists() {
                        let s = full.to_string_lossy().to_string();
                        if cp_seen.insert(s.clone()) {
                            cp_entries.push(s);
                        }
                    }
                } else if let Some(name) = lib.get("name").and_then(|v| v.as_str()) {
                    if let Some(rel) = maven_to_path(name) {
                        let full = libs_dir.join(rel);
                        if full.exists() {
                            let s = full.to_string_lossy().to_string();
                            if cp_seen.insert(s.clone()) {
                                cp_entries.push(s);
                            }
                        }
                    }
                }
                // Extract Windows native DLLs if present
                if let Some(nat_rel) = lib
                    .pointer("/downloads/classifiers/natives-windows/path")
                    .and_then(|v| v.as_str())
                {
                    let nat_jar = libs_dir.join(nat_rel);
                    if nat_jar.exists() {
                        let _ = extract_natives(&nat_jar, &natives_dir);
                    }
                }
            }
        }
    }

    // Add client JAR (vanilla/Fabric/Quilt always need it; Forge 1.20.1 uses its own module path/client-srg)
    if low_loader != "forge" && low_loader != "neoforge" {
        let client_str = client_jar.to_string_lossy().to_string();
        if cp_seen.insert(client_str.clone()) {
            cp_entries.push(client_str);
        }
    }

    let classpath = cp_entries.join(";");
    let username = account.map(|a| a.username.as_str()).unwrap_or("FatGoatsPlayer");
    let uuid = account
        .map(|a| a.uuid.as_str())
        .unwrap_or("00000000-0000-0000-0000-000000000000");
    let is_offline = account.map(|a| a.is_offline_dev).unwrap_or(true);
    let access_token = if is_offline {
        "0".to_string()
    } else {
        security::get_mc_access_token().unwrap_or_else(|| "0".to_string())
    };
    let user_type = if is_offline { "legacy" } else { "msa" };

    let resolve = |s: &str| -> String {
        s.replace("${natives_directory}", &natives_dir.to_string_lossy())
            .replace("${launcher_name}", "FatGoatsLauncher")
            .replace("${launcher_version}", env!("CARGO_PKG_VERSION"))
            .replace("${classpath}", &classpath)
            .replace("${library_directory}", &libs_dir.to_string_lossy())
            .replace("${classpath_separator}", ";")
            .replace("${version_name}", &version_name)
            .replace("${auth_player_name}", username)
            .replace("${game_directory}", &instance.to_string_lossy())
            .replace("${assets_root}", &mc_root.join("assets").to_string_lossy())
            .replace("${assets_index_name}", &asset_index)
            .replace("${auth_uuid}", uuid)
            .replace("${auth_access_token}", &access_token)
            .replace("${clientid}", "0")
            .replace("${auth_xuid}", "0")
            .replace("${user_type}", user_type)
            .replace("${version_type}", "release")
    };

    let ram = settings.allocated_ram_mb.max(2048);
    let mut jvm_args = vec![
        format!("-Xms{}M", (ram / 2).max(1024)),
        format!("-Xmx{ram}M"),
        format!("-Djava.library.path={}", natives_dir.to_string_lossy()),
    ];

    if settings.auto_optimize_jvm {
        jvm_args.extend(recommended_jvm_flags(
            &settings.jvm_preset,
            mc.java_major,
            &settings.custom_jvm_args,
        ));
    }
    if !mc.jvm_args.trim().is_empty() {
        jvm_args.extend(mc.jvm_args.split_whitespace().map(String::from));
    }
    if let Some(extra) = extra_args {
        jvm_args.extend(extra.split_whitespace().map(String::from));
    }

    // Add loader + vanilla JVM arguments (required for Forge BootstrapLauncher module path!)
    for source in [Some(&vanilla_json), loader_json.as_ref()].into_iter().flatten() {
        if let Some(arr) = source.pointer("/arguments/jvm").and_then(|v| v.as_array()) {
            for item in arr {
                if let Some(s) = item.as_str() {
                    let r = resolve(s);
                    // Avoid duplicate -cp/-Djava.library.path handled explicitly below
                    if r != "-cp" && r != "${classpath}" && !r.starts_with("-Djava.library.path=") {
                        jvm_args.push(r);
                    }
                } else if item.is_object() && rule_list_allows_windows(item.get("rules")) {
                    if let Some(val) = item.get("value") {
                        if let Some(s) = val.as_str() {
                            jvm_args.push(resolve(s));
                        } else if let Some(vs) = val.as_array() {
                            for v in vs {
                                if let Some(s) = v.as_str() {
                                    jvm_args.push(resolve(s));
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    jvm_args.push("-cp".to_string());
    jvm_args.push(classpath.clone());
    jvm_args.push(main_class.clone());

    // Build Game Arguments
    let mut game_args: Vec<String> = Vec::new();
    for source in [Some(&vanilla_json), loader_json.as_ref()].into_iter().flatten() {
        if let Some(arr) = source.pointer("/arguments/game").and_then(|v| v.as_array()) {
            for item in arr {
                if let Some(s) = item.as_str() {
                    game_args.push(resolve(s));
                }
            }
        }
    }

    // Direct-connect multiplayer when configured
    let mode = launch_mode_override.unwrap_or(&pack.default_launch_mode);
    if mode == "auto-join" && !mc.server_address.trim().is_empty() {
        game_args.push("--quickPlayMultiplayer".to_string());
        game_args.push(format!("{}:{}", mc.server_address, mc.server_port));
    }

    let mut cmd = Command::new(&javaw);
    cmd.current_dir(&instance);
    cmd.args(&jvm_args);
    cmd.args(&game_args);

    let child = cmd
        .spawn()
        .map_err(|e| format!("Failed launching Minecraft JVM: {e}"))?;

    let preview = format!(
        "\"{}\" -Xmx{}M {} ...{}",
        javaw.display(),
        ram,
        main_class,
        if safe_mode { " [SAFE MODE]" } else { "" }
    );

    Ok(LaunchOutcome {
        launched: true,
        pid: Some(child.id()),
        command_preview: preview,
        message: format!(
            "Launching {} ({} {})!",
            pack.name, mc.loader, mc.mc_version
        ),
        java_path: Some(javaw.to_string_lossy().to_string()),
    })
}

fn http_client(timeout_secs: u64) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(timeout_secs))
        .user_agent("FatGoats-Launcher/1.2")
        .build()
        .map_err(|e| e.to_string())
}

async fn download_bytes_to_file(
    client: &reqwest::Client,
    url: &str,
    dest: &Path,
) -> Result<(), String> {
    if let Some(parent) = dest.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Failed downloading {url}: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {} downloading {url}", resp.status()));
    }
    let bytes = resp.bytes().await.map_err(|e| e.to_string())?;
    let mut f = File::create(dest).map_err(|e| e.to_string())?;
    f.write_all(&bytes).map_err(|e| e.to_string())?;
    Ok(())
}

fn library_allowed_on_windows(lib: &serde_json::Value) -> bool {
    rule_list_allows_windows(lib.get("rules"))
}

fn rule_list_allows_windows(rules_opt: Option<&serde_json::Value>) -> bool {
    let Some(rules) = rules_opt.and_then(|v| v.as_array()) else {
        return true;
    };
    let mut allowed = false;
    for rule in rules {
        let action = rule["action"].as_str().unwrap_or("allow");
        let os_match = match rule.pointer("/os/name").and_then(|v| v.as_str()) {
            Some(name) => name.eq_ignore_ascii_case("windows"),
            None => true,
        };
        let arch_match = match rule.pointer("/os/arch").and_then(|v| v.as_str()) {
            Some(arch) => arch == "x86_64" || arch == "amd64",
            None => true,
        };
        if os_match && arch_match {
            allowed = action == "allow";
        }
    }
    allowed
}

fn maven_to_path(coord: &str) -> Option<String> {
    let parts: Vec<&str> = coord.split(':').collect();
    if parts.len() < 3 {
        return None;
    }
    let group_path = parts[0].replace('.', "/");
    let artifact = parts[1];
    let version = parts[2];
    let classifier = parts.get(3).map(|s| {
        s.split('@').next().unwrap_or(s)
    });
    let file = match classifier {
        Some(c) if !c.is_empty() => format!("{artifact}-{version}-{c}.jar"),
        _ => format!("{artifact}-{version}.jar"),
    };
    Some(format!("{group_path}/{artifact}/{version}/{file}"))
}

fn extract_natives(jar_path: &Path, natives_dir: &Path) -> Result<(), String> {
    let file = File::open(jar_path).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| e.to_string())?;
    for i in 0..archive.len() {
        let Ok(mut entry) = archive.by_index(i) else {
            continue;
        };
        let name = entry.name().to_string();
        if name.starts_with("META-INF") || !name.to_lowercase().ends_with(".dll") {
            continue;
        }
        let file_name = Path::new(&name).file_name().unwrap_or_default();
        let out_path = natives_dir.join(file_name);
        if !out_path.exists() {
            if let Ok(mut out) = File::create(&out_path) {
                let _ = std::io::copy(&mut entry, &mut out);
            }
        }
    }
    Ok(())
}

fn find_javaw(dir: &Path) -> Option<PathBuf> {
    if !dir.exists() {
        return None;
    }
    let direct = dir.join("bin").join("javaw.exe");
    if direct.exists() {
        return Some(direct);
    }
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                if let Some(found) = find_javaw(&p) {
                    return Some(found);
                }
            }
        }
    }
    None
}

fn check_java_major(javaw: &Path) -> Option<u32> {
    let java_exe = javaw.with_file_name("java.exe");
    let mut cmd = Command::new(java_exe);
    cmd.arg("-version");
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let out = cmd.output().ok()?;
    let text = format!(
        "{}{}",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    );
    let quoted = text.split('"').nth(1)?;
    if let Some(rest) = quoted.strip_prefix("1.") {
        rest.split('.').next()?.parse().ok()
    } else {
        quoted.split('.').next()?.parse().ok()
    }
}

pub fn recommended_jvm_flags(preset: &str, java_major: u32, custom: &str) -> Vec<String> {
    match preset {
        "zgc" if java_major >= 17 => vec![
            "-XX:+UseZGC",
            "-XX:+UnlockExperimentalVMOptions",
            "-XX:+DisableExplicitGC",
            "-XX:+AlwaysPreTouch",
        ]
        .into_iter()
        .map(String::from)
        .collect(),
        "custom" => custom.split_whitespace().map(String::from).collect(),
        _ => vec![
            "-XX:+UseG1GC",
            "-XX:+ParallelRefProcEnabled",
            "-XX:MaxGCPauseMillis=200",
            "-XX:+UnlockExperimentalVMOptions",
            "-XX:+DisableExplicitGC",
            "-XX:+AlwaysPreTouch",
            "-XX:G1NewSizePercent=30",
            "-XX:G1MaxNewSizePercent=40",
            "-XX:G1HeapRegionSize=8M",
            "-XX:G1ReservePercent=20",
            "-XX:G1HeapWastePercent=5",
            "-XX:G1MixedGCCountTarget=4",
            "-XX:InitiatingHeapOccupancyPercent=15",
            "-XX:G1MixedGCLiveThresholdPercent=90",
            "-XX:G1RSetUpdatingPauseTimePercent=5",
            "-XX:SurvivorRatio=32",
            "-XX:+PerfDisableSharedMem",
            "-XX:MaxTenuringThreshold=1",
        ]
        .into_iter()
        .map(String::from)
        .collect(),
    }
}

/// Sync options.txt cleanly between shared cloud-settings backup and an instance.
pub fn sync_cloud_options(pack_id: &str, push: bool) -> Result<(), String> {
    let inst_opts = paths::instance_dir(pack_id).join("options.txt");
    let cloud_opts = paths::cloud_settings_dir().join("options.txt");

    if push && inst_opts.exists() {
        fs::copy(&inst_opts, &cloud_opts).map_err(|e| e.to_string())?;
    } else if !push && cloud_opts.exists() && !inst_opts.exists() {
        fs::copy(&cloud_opts, &inst_opts).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generates_aikar_and_zgc_flags() {
        let aikar = recommended_jvm_flags("aikar", 17, "");
        assert!(aikar.iter().any(|f| f == "-XX:+UseG1GC"));
        let zgc = recommended_jvm_flags("zgc", 21, "");
        assert!(zgc.iter().any(|f| f == "-XX:+UseZGC"));
    }

    #[test]
    fn converts_maven_coords_to_path() {
        assert_eq!(
            maven_to_path("net.fabricmc:fabric-loader:0.16.10"),
            Some("net/fabricmc/fabric-loader/0.16.10/fabric-loader-0.16.10.jar".into())
        );
    }
}
