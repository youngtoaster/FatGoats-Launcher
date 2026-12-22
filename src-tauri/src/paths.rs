use directories::ProjectDirs;
use std::fs;
use std::path::PathBuf;

pub fn app_data_dir() -> PathBuf {
    let dir = ProjectDirs::from("com", "FatGoats", "FatGoatsLauncher")
        .map(|p| p.data_dir().to_path_buf())
        .unwrap_or_else(|| PathBuf::from(".fatgoats-launcher"));
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn instances_dir() -> PathBuf {
    let dir = app_data_dir().join("instances");
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn instance_dir(pack_id: &str) -> PathBuf {
    let safe_id: String = pack_id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    let id = if safe_id.is_empty() {
        "default-instance".to_string()
    } else {
        safe_id
    };
    let dir = instances_dir().join(id);
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn archive_dir(pack_id: &str) -> PathBuf {
    let dir = instance_dir(pack_id).join(".fatgoats-archive");
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn runtimes_dir() -> PathBuf {
    let dir = app_data_dir().join("runtimes");
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn cloud_settings_dir() -> PathBuf {
    let dir = app_data_dir().join("cloud-settings");
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn cache_dir() -> PathBuf {
    let dir = app_data_dir().join("cache");
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn backups_dir(pack_id: &str) -> PathBuf {
    let dir = instance_dir(pack_id).join("backups");
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn settings_path() -> PathBuf {
    app_data_dir().join("settings.json")
}

pub fn tracked_files_path(pack_id: &str) -> PathBuf {
    instance_dir(pack_id).join(".fatgoats-manifest-files.json")
}

pub fn mc_shared_dir() -> PathBuf {
    let dir = app_data_dir().join("minecraft-shared");
    let _ = fs::create_dir_all(&dir);
    dir
}
