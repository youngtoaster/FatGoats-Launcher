use crate::models::{LocalAssetFile, PackEntry, PreFlightReport, SystemSpecs};
use crate::paths;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;
use sysinfo::{Disks, System};
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

pub fn detect_system_specs() -> SystemSpecs {
    let mut sys = System::new_all();
    sys.refresh_all();

    let total_ram_mb = sys.total_memory() / (1024 * 1024);
    let available_ram_mb = sys.available_memory() / (1024 * 1024);

    // Smart RAM recommendation: never starve Windows (leave >= 4GB), cap default at 8GB
    let recommended_ram_mb = if total_ram_mb >= 24_000 {
        8192
    } else if total_ram_mb >= 16_000 {
        6144
    } else if total_ram_mb >= 8_000 {
        4096
    } else {
        (total_ram_mb / 2).max(2048)
    };

    let data_dir = paths::app_data_dir();
    let disks = Disks::new_with_refreshed_list();
    let mut free_disk_mb = 0u64;
    let mut best_match_len = 0usize;

    for disk in disks.list() {
        let mount = disk.mount_point().to_string_lossy();
        let data_str = data_dir.to_string_lossy();
        if data_str
            .to_lowercase()
            .starts_with(&mount.to_lowercase())
            && mount.len() >= best_match_len
        {
            best_match_len = mount.len();
            free_disk_mb = disk.available_space() / (1024 * 1024);
        }
    }

    let cpu_brand = sys
        .cpus()
        .first()
        .map(|c| c.brand().to_string())
        .unwrap_or_else(|| "Unknown CPU".to_string());

    let os_name = System::long_os_version().unwrap_or_else(|| std::env::consts::OS.to_string());

    SystemSpecs {
        total_ram_mb,
        available_ram_mb,
        recommended_ram_mb,
        free_disk_mb,
        cpu_brand,
        cpu_cores: sys.cpus().len(),
        os_name,
    }
}

pub fn preflight_check(pack: &PackEntry) -> PreFlightReport {
    let sys = detect_system_specs();
    let mut warnings = Vec::new();
    let required_disk_mb = pack.recommended_specs.disk_space_mb.max(500);
    let min_ram_mb = pack.recommended_specs.min_ram_mb.max(2048);
    let rec_ram_mb = pack.recommended_specs.recommended_ram_mb.max(min_ram_mb);

    if sys.free_disk_mb > 0 && sys.free_disk_mb < required_disk_mb {
        warnings.push(format!(
            "Low disk space: {:.1} GB free, {:.1} GB recommended.",
            sys.free_disk_mb as f64 / 1024.0,
            required_disk_mb as f64 / 1024.0
        ));
    }

    if sys.total_ram_mb < min_ram_mb {
        warnings.push(format!(
            "System RAM ({:.1} GB) is below minimum requirement ({:.1} GB).",
            sys.total_ram_mb as f64 / 1024.0,
            min_ram_mb as f64 / 1024.0
        ));
    } else if sys.total_ram_mb < rec_ram_mb {
        warnings.push(format!(
            "System RAM ({:.1} GB) meets minimum, though {:.1} GB is recommended for smooth FPS.",
            sys.total_ram_mb as f64 / 1024.0,
            rec_ram_mb as f64 / 1024.0
        ));
    }

    PreFlightReport {
        ok: warnings.is_empty(),
        warnings,
        system: sys,
        required_disk_mb,
        recommended_ram_mb: rec_ram_mb,
        min_ram_mb,
    }
}

pub fn open_path_in_explorer(path: &Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(path)
            .spawn()
            .map_err(|e| format!("Failed to open folder: {e}"))?;
        return Ok(());
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = path;
        Err("Explorer integration is Windows-only.".into())
    }
}

pub fn create_desktop_shortcut(pack_id: &str, pack_name: &str) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        let safe_name: String = pack_name
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == ' ' || *c == '-' || *c == '_')
            .collect();
        let file_name = format!("{}.lnk", safe_name.trim());
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let uri_arg = format!("fatgoats://launch/{pack_id}");

        let ps = format!(
            "$s=(New-Object -COM WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\\{}');$s.TargetPath='{}';$s.Arguments='{}';$s.IconLocation='{},0';$s.Description='Launch {} via FatGoats Launcher';$s.Save();Write-Output $s.FullName",
            file_name.replace('\'', "''"),
            exe.to_string_lossy().replace('\'', "''"),
            uri_arg.replace('\'', "''"),
            exe.to_string_lossy().replace('\'', "''"),
            pack_name.replace('\'', "''")
        );

        use std::os::windows::process::CommandExt;
        let out = std::process::Command::new("powershell")
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-WindowStyle",
                "Hidden",
                "-ExecutionPolicy",
                "Bypass",
                "-Command",
                &ps,
            ])
            .creation_flags(0x0800_0000)
            .output()
            .map_err(|e| format!("PowerShell shortcut failed: {e}"))?;

        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr).to_string());
        }
        Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (pack_id, pack_name);
        Err("Desktop shortcuts are supported on Windows.".into())
    }
}

pub fn list_local_assets(pack_id: &str, kind: &str) -> Vec<LocalAssetFile> {
    let base = paths::instance_dir(pack_id);
    let subdir = match kind {
        "shader" => "shaderpacks",
        "resourcepack" => "resourcepacks",
        "screenshot" => "screenshots",
        "world" => "saves",
        _ => "mods",
    };
    let dir = base.join(subdir);
    let Ok(entries) = fs::read_dir(&dir) else {
        return Vec::new();
    };

    let mut items = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        let name = entry.file_name().to_string_lossy().to_string();
        if kind == "world" && !meta.is_dir() {
            continue;
        }
        if kind != "world" && !meta.is_file() {
            continue;
        }
        let enabled = !name.ends_with(".disabled");
        let modified_at = meta
            .modified()
            .ok()
            .map(|t| {
                let dt: chrono::DateTime<chrono::Utc> = t.into();
                dt.to_rfc3339()
            })
            .unwrap_or_default();

        items.push(LocalAssetFile {
            name,
            path: path.to_string_lossy().to_string(),
            size: if meta.is_dir() {
                dir_size(&path)
            } else {
                meta.len()
            },
            kind: kind.to_string(),
            modified_at,
            enabled,
        });
    }

    items.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
    items
}

pub fn toggle_local_asset(file_path: &str, enable: bool) -> Result<String, String> {
    let path = Path::new(file_path);
    if !path.exists() {
        return Err("File no longer exists.".into());
    }
    let name = path
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .ok_or("Invalid path")?;
    let new_name = if enable {
        name.strip_suffix(".disabled").unwrap_or(&name).to_string()
    } else if name.ends_with(".disabled") {
        name
    } else {
        format!("{name}.disabled")
    };
    let dest = path.with_file_name(new_name);
    fs::rename(path, &dest).map_err(|e| e.to_string())?;
    Ok(dest.to_string_lossy().to_string())
}

pub fn backup_world(pack_id: &str, world_name: &str) -> Result<String, String> {
    let world_dir = paths::instance_dir(pack_id).join("saves").join(world_name);
    if !world_dir.exists() {
        return Err(format!("World '{world_name}' not found."));
    }
    let backups = paths::backups_dir(pack_id);
    let stamp = chrono::Utc::now().format("%Y%m%d-%H%M%S").to_string();
    let safe_world: String = world_name
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_' || *c == ' ')
        .collect();
    let zip_path = backups.join(format!("{}-{stamp}.zip", safe_world.trim()));
    let file = File::create(&zip_path).map_err(|e| e.to_string())?;
    let mut zip = ZipWriter::new(file);
    let opts = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);

    add_dir_to_zip(&mut zip, &world_dir, &world_dir, opts)?;
    zip.finish().map_err(|e| e.to_string())?;
    Ok(zip_path.to_string_lossy().to_string())
}

fn add_dir_to_zip(
    zip: &mut ZipWriter<File>,
    root: &Path,
    current: &Path,
    opts: SimpleFileOptions,
) -> Result<(), String> {
    for entry in fs::read_dir(current).map_err(|e| e.to_string())?.flatten() {
        let path = entry.path();
        let rel = path
            .strip_prefix(root)
            .map_err(|e| e.to_string())?
            .to_string_lossy()
            .replace('\\', "/");
        if path.is_dir() {
            zip.add_directory(format!("{rel}/"), opts)
                .map_err(|e| e.to_string())?;
            add_dir_to_zip(zip, root, &path, opts)?;
        } else {
            zip.start_file(&rel, opts).map_err(|e| e.to_string())?;
            let mut f = File::open(&path).map_err(|e| e.to_string())?;
            let mut buf = Vec::new();
            f.read_to_end(&mut buf).map_err(|e| e.to_string())?;
            zip.write_all(&buf).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

fn dir_size(path: &Path) -> u64 {
    let mut total = 0u64;
    if let Ok(entries) = fs::read_dir(path) {
        for entry in entries.flatten() {
            let p = entry.path();
            if let Ok(m) = entry.metadata() {
                if m.is_dir() {
                    total += dir_size(&p);
                } else {
                    total += m.len();
                }
            }
        }
    }
    total
}
