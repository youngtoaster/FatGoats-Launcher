use crate::models::{ConflictIssue, PackEntry};
use crate::paths;
use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
use std::io::Read;
use zip::ZipArchive;

#[derive(Debug)]
struct ModMeta {
    mod_id: String,
    loader: String,
    filename: String,
    required_deps: Vec<String>,
}

/// Scans installed JAR files in `<instance>/mods/` reading `META-INF/mods.toml` (Forge/NeoForge)
/// and `fabric.mod.json` / `quilt.mod.json` to catch duplicates, missing dependencies, and loader mismatches.
pub fn scan_mod_conflicts(pack: &PackEntry) -> Vec<ConflictIssue> {
    let mods_dir = paths::instance_dir(&pack.id).join("mods");
    let mut issues = Vec::new();
    let expected_loader = pack
        .minecraft
        .as_ref()
        .map(|m| m.loader.to_lowercase())
        .unwrap_or_default();

    let Ok(entries) = fs::read_dir(&mods_dir) else {
        return issues;
    };

    let mut parsed_mods = Vec::new();
    let mut id_to_files: HashMap<String, Vec<String>> = HashMap::new();

    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("jar") {
            continue;
        }
        let filename = entry.file_name().to_string_lossy().to_string();
        if filename.ends_with(".disabled") {
            continue;
        }

        match read_jar_metadata(&path, &filename) {
            Ok(Some(meta)) => {
                id_to_files
                    .entry(meta.mod_id.clone())
                    .or_default()
                    .push(meta.filename.clone());
                parsed_mods.push(meta);
            }
            Ok(None) => {}
            Err(err) => {
                issues.push(ConflictIssue {
                    severity: "warning".into(),
                    kind: "parse-warning".into(),
                    mod_id: filename.clone(),
                    message: format!("Could not read metadata from {filename}: {err}"),
                    files: vec![filename],
                });
            }
        }
    }

    // 1. Duplicate mod IDs
    for (mod_id, files) in &id_to_files {
        if files.len() > 1 {
            issues.push(ConflictIssue {
                severity: "error".into(),
                kind: "duplicate".into(),
                mod_id: mod_id.clone(),
                message: format!(
                    "Duplicate mod '{mod_id}' detected in {} JAR files. Remove the older copy before launching.",
                    files.len()
                ),
                files: files.clone(),
            });
        }
    }

    // Built-in virtual mod IDs that loaders provide automatically
    let mut present_ids: HashSet<String> = id_to_files.keys().cloned().collect();
    for builtin in [
        "minecraft",
        "forge",
        "neoforge",
        "fabric",
        "fabricloader",
        "fabric-api",
        "quilt_loader",
        "java",
    ] {
        present_ids.insert(builtin.to_string());
    }

    for meta in &parsed_mods {
        // 2. Loader mismatch
        let compatible = match expected_loader.as_str() {
            "forge" | "neoforge" => meta.loader == "forge" || meta.loader == "neoforge",
            "fabric" => meta.loader == "fabric",
            "quilt" => meta.loader == "quilt" || meta.loader == "fabric",
            _ => true,
        };
        if !expected_loader.is_empty() && !compatible {
            issues.push(ConflictIssue {
                severity: "error".into(),
                kind: "loader-mismatch".into(),
                mod_id: meta.mod_id.clone(),
                message: format!(
                    "{} is built for {}, but this pack runs {}.",
                    meta.filename, meta.loader, expected_loader
                ),
                files: vec![meta.filename.clone()],
            });
        }

        // 3. Missing required dependencies
        for dep in &meta.required_deps {
            let dep_low = dep.to_lowercase();
            if !present_ids.contains(&dep_low) {
                issues.push(ConflictIssue {
                    severity: "warning".into(),
                    kind: "missing-dependency".into(),
                    mod_id: meta.mod_id.clone(),
                    message: format!(
                        "{} requires missing dependency '{}'.",
                        meta.filename, dep
                    ),
                    files: vec![meta.filename.clone()],
                });
            }
        }
    }

    issues
}

fn read_jar_metadata(path: &std::path::Path, filename: &str) -> Result<Option<ModMeta>, String> {
    let file = File::open(path).map_err(|e| e.to_string())?;
    let mut archive = ZipArchive::new(file).map_err(|e| e.to_string())?;

    // Check Forge / NeoForge mods.toml
    for toml_path in ["META-INF/mods.toml", "META-INF/neoforge.mods.toml"] {
        if let Ok(mut entry) = archive.by_name(toml_path) {
            let mut content = String::new();
            entry.read_to_string(&mut content).map_err(|e| e.to_string())?;
            if let Ok(val) = content.parse::<toml::Value>() {
                let mod_id = val
                    .get("mods")
                    .and_then(|m| m.as_array())
                    .and_then(|arr| arr.first())
                    .and_then(|first| first.get("modId"))
                    .and_then(|s| s.as_str())
                    .unwrap_or("unknown")
                    .to_lowercase();

                let mut deps = Vec::new();
                if let Some(dep_table) = val.get("dependencies").and_then(|d| d.as_table()) {
                    if let Some(arr) = dep_table.get(&mod_id).and_then(|v| v.as_array()) {
                        for item in arr {
                            let mandatory = item
                                .get("mandatory")
                                .and_then(|b| b.as_bool())
                                .unwrap_or(false);
                            if mandatory {
                                if let Some(id) = item.get("modId").and_then(|s| s.as_str()) {
                                    deps.push(id.to_string());
                                }
                            }
                        }
                    }
                }
                return Ok(Some(ModMeta {
                    mod_id,
                    loader: if toml_path.contains("neoforge") {
                        "neoforge".into()
                    } else {
                        "forge".into()
                    },
                    filename: filename.to_string(),
                    required_deps: deps,
                }));
            }
        }
    }

    // Check Fabric fabric.mod.json
    if let Ok(mut entry) = archive.by_name("fabric.mod.json") {
        let mut content = String::new();
        entry.read_to_string(&mut content).map_err(|e| e.to_string())?;
        if let Ok(val) = serde_json::from_str::<serde_json::Value>(&content) {
            let mod_id = val
                .get("id")
                .and_then(|s| s.as_str())
                .unwrap_or("unknown")
                .to_lowercase();
            let deps = val
                .get("depends")
                .and_then(|d| d.as_object())
                .map(|obj| obj.keys().cloned().collect())
                .unwrap_or_default();
            return Ok(Some(ModMeta {
                mod_id,
                loader: "fabric".into(),
                filename: filename.to_string(),
                required_deps: deps,
            }));
        }
    }

    Ok(None)
}
