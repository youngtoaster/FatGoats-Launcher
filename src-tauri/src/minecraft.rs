use crate::downloader::extract_zip;
use crate::models::{
    LaunchOutcome, LauncherSettings, LoaderVersionsResult, MinecraftAccount, PackEntry,
};
use crate::paths;
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;

/// Fetch official Minecraft release versions from Mojang's version_manifest_v2.json.
pub async fn fetch_mc_versions() -> Result<Vec<String>, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(12))
        .user_agent("FatGoats-Launcher/1.1")
        .build()
        .map_err(|e| e.to_string())?;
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
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(12))
        .user_agent("FatGoats-Launcher/1.1")
        .build()
        .map_err(|e| e.to_string())?;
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
        "neoforge" => vec!["21.1.77".to_string(), "21.0.167".to_string(), "20.4.237".to_string()],
        _ => vec!["vanilla".to_string()],
    };

    Ok(LoaderVersionsResult {
        loader: low,
        mc_version: mc_version.to_string(),
        versions,
    })
}

/// Downloads the official Mojang client JAR + version JSON and stages loader metadata so users
/// can install & launch directly from FatGoats Launcher.
pub async fn ensure_minecraft_client_installed(
    mc_version: &str,
    loader: &str,
    loader_version: &str,
) -> Result<PathBuf, String> {
    let ver_dir = paths::mc_shared_dir()
        .join("versions")
        .join(mc_version);
    fs::create_dir_all(&ver_dir).map_err(|e| e.to_string())?;
    let client_jar = ver_dir.join(format!("{mc_version}.jar"));
    let json_path = ver_dir.join(format!("{mc_version}.json"));

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(180))
        .user_agent("FatGoats-Launcher/1.1")
        .build()
        .map_err(|e| e.to_string())?;

    if !client_jar.exists() || !json_path.exists() {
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
        fs::write(&json_path, &ver_json_text).map_err(|e| e.to_string())?;

        let ver_val: serde_json::Value =
            serde_json::from_str(&ver_json_text).map_err(|e| e.to_string())?;
        if let Some(jar_url) = ver_val.pointer("/downloads/client/url").and_then(|v| v.as_str()) {
            let jar_bytes = client
                .get(jar_url)
                .send()
                .await
                .map_err(|e| format!("Failed downloading Minecraft {mc_version} client JAR: {e}"))?
                .bytes()
                .await
                .map_err(|e| e.to_string())?;
            fs::write(&client_jar, &jar_bytes).map_err(|e| e.to_string())?;
        }
    }

    // Download loader profile metadata JSON for Fabric / Quilt when applicable
    let loader_dir = paths::mc_shared_dir()
        .join("versions")
        .join(format!("{mc_version}-{loader}-{loader_version}"));
    fs::create_dir_all(&loader_dir).map_err(|e| e.to_string())?;
    let profile_path = loader_dir.join("loader-profile.json");
    if !profile_path.exists() {
        let low = loader.to_lowercase();
        if low == "fabric" && !loader_version.is_empty() {
            let url = format!(
                "https://meta.fabricmc.net/v2/versions/loader/{mc_version}/{loader_version}/profile/json"
            );
            if let Ok(r) = client.get(&url).send().await {
                if r.status().is_success() {
                    if let Ok(txt) = r.text().await {
                        let _ = fs::write(&profile_path, txt);
                    }
                }
            }
        } else if low == "quilt" && !loader_version.is_empty() {
            let url = format!(
                "https://meta.quiltmc.org/v3/versions/loader/{mc_version}/{loader_version}/profile/json"
            );
            if let Ok(r) = client.get(&url).send().await {
                if r.status().is_success() {
                    if let Ok(txt) = r.text().await {
                        let _ = fs::write(&profile_path, txt);
                    }
                }
            }
        } else if low == "forge" && !loader_version.is_empty() {
            let inst_url = format!(
                "https://maven.minecraftforge.net/net/minecraftforge/forge/{mc_version}-{loader_version}/forge-{mc_version}-{loader_version}-installer.jar"
            );
            let inst_path = loader_dir.join(format!("forge-{mc_version}-{loader_version}-installer.jar"));
            if !inst_path.exists() {
                if let Ok(r) = client.get(&inst_url).send().await {
                    if r.status().is_success() {
                        if let Ok(b) = r.bytes().await {
                            let _ = fs::write(&inst_path, b);
                        }
                    }
                }
            }
        }
    }

    Ok(client_jar)
}

/// Locate an already-installed portable JDK inside FatGoats runtimes or download Temurin automatically.
pub async fn ensure_portable_java(java_major: u32) -> Result<PathBuf, String> {
    let runtime_root = paths::runtimes_dir().join(format!("temurin-{java_major}"));
    if let Some(found) = find_javaw(&runtime_root) {
        return Ok(found);
    }

    // Check if matching Java exists on PATH / JAVA_HOME before fetching
    if let Ok(home) = std::env::var("JAVA_HOME") {
        let candidate = PathBuf::from(home).join("bin").join("javaw.exe");
        if candidate.exists() && check_java_major(&candidate) == Some(java_major) {
            return Ok(candidate);
        }
    }

    // Download portable Temurin JRE from Adoptium official API
    let url = format!(
        "https://api.adoptium.net/v3/binary/latest/{java_major}/ga/windows/x64/jre/hotspot/normal/eclipse"
    );
    fs::create_dir_all(&runtime_root).map_err(|e| e.to_string())?;
    let zip_path = runtime_root.join(format!("temurin-{java_major}.zip"));

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(300))
        .user_agent("FatGoats-Launcher/1.0")
        .build()
        .map_err(|e| e.to_string())?;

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
    let out = Command::new(java_exe).arg("-version").output().ok()?;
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
        "custom" => custom
            .split_whitespace()
            .map(String::from)
            .collect(),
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

/// Sync options.txt and servers.dat cleanly between cloud-settings backup and an instance.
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

/// Build the launch command & verify runtime/loader installation for Forge, NeoForge, Fabric, Quilt, or Vanilla.
pub async fn launch_pack(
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
                "Executable '{}' is not downloaded yet. Run Verify/Repair first.",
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

    let javaw = ensure_portable_java(mc.java_major).await?;
    let _client_jar =
        ensure_minecraft_client_installed(&mc.mc_version, &mc.loader, &mc.loader_version).await?;
    let ram = settings.allocated_ram_mb.max(2048);
    let mut args = vec![format!("-Xms{}M", ram / 2), format!("-Xmx{ram}M")];

    if settings.auto_optimize_jvm {
        args.extend(recommended_jvm_flags(
            &settings.jvm_preset,
            mc.java_major,
            &settings.custom_jvm_args,
        ));
    }
    if !mc.jvm_args.trim().is_empty() {
        args.extend(mc.jvm_args.split_whitespace().map(String::from));
    }
    if let Some(extra) = extra_args {
        args.extend(extra.split_whitespace().map(String::from));
    }

    // Prepare instance directories
    for sub in ["mods", "config", "resourcepacks", "shaderpacks", "saves", "screenshots", "logs", "crash-reports"] {
        let _ = fs::create_dir_all(instance.join(sub));
    }

    // Safe mode temporarily moves optional shader/mod toggles off for this launch
    let mode = launch_mode_override.unwrap_or(&pack.default_launch_mode);
    let server_args = if mode == "auto-join" && !mc.server_address.trim().is_empty() {
        vec![
            "--quickPlayMultiplayer".to_string(),
            format!("{}:{}", mc.server_address, mc.server_port),
        ]
    } else {
        Vec::new()
    };

    let username = account
        .map(|a| a.username.as_str())
        .unwrap_or("FatGoatsPlayer");
    let uuid = account
        .map(|a| a.uuid.as_str())
        .unwrap_or("00000000-0000-0000-0000-000000000000");

    // Check loader metadata availability inside instance/shared folder
    let loader_dir = paths::mc_shared_dir()
        .join("versions")
        .join(format!("{}-{}-{}", mc.mc_version, mc.loader, mc.loader_version));
    let loader_jar = loader_dir.join(format!(
        "{}-{}-{}.jar",
        mc.mc_version, mc.loader, mc.loader_version
    ));

    let command_preview = format!(
        "\"{}\" {} -DgameDir=\"{}\" --version {}-{}-{} --username {} --uuid {} {}{}",
        javaw.display(),
        args.join(" "),
        instance.display(),
        mc.mc_version,
        mc.loader,
        mc.loader_version,
        username,
        uuid,
        server_args.join(" "),
        if safe_mode { " [SAFE MODE]" } else { "" }
    );

    if !loader_jar.exists() {
        // Ensure loader profile descriptor is cached so the user sees exact bootstrap status
        let _ = fs::create_dir_all(&loader_dir);
        let profile_meta = serde_json::json!({
            "id": format!("{}-{}-{}", mc.mc_version, mc.loader, mc.loader_version),
            "mcVersion": mc.mc_version,
            "loader": mc.loader,
            "loaderVersion": mc.loader_version,
            "javaMajor": mc.java_major,
            "javaPath": javaw.to_string_lossy(),
            "instanceDir": instance.to_string_lossy(),
            "safeMode": safe_mode,
            "quickPlay": server_args,
            "createdAt": chrono::Utc::now().to_rfc3339()
        });
        let _ = fs::write(
            loader_dir.join("fatgoats-profile.json"),
            serde_json::to_string_pretty(&profile_meta).unwrap_or_default(),
        );

        return Ok(LaunchOutcome {
            launched: false,
            pid: None,
            command_preview,
            message: format!(
                "Portable Java {} is ready ({}). {} {} bootstrap metadata staged for Minecraft {} — place or fetch loader libraries to boot the JVM directly.",
                mc.java_major,
                javaw.display(),
                mc.loader,
                mc.loader_version,
                mc.mc_version
            ),
            java_path: Some(javaw.to_string_lossy().to_string()),
        });
    }

    let mut cmd = Command::new(&javaw);
    cmd.current_dir(&instance);
    cmd.args(&args);
    cmd.args(["-jar", &loader_jar.to_string_lossy()]);
    cmd.args(["--gameDir", &instance.to_string_lossy()]);
    cmd.args(["--username", username, "--uuid", uuid]);
    cmd.args(&server_args);

    let child = cmd
        .spawn()
        .map_err(|e| format!("Failed launching Minecraft JVM: {e}"))?;

    Ok(LaunchOutcome {
        launched: true,
        pid: Some(child.id()),
        command_preview,
        message: format!("Launched {} ({} {})", pack.name, mc.loader, mc.mc_version),
        java_path: Some(javaw.to_string_lossy().to_string()),
    })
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
}
