use crate::models::CrashReportInfo;
use crate::paths;
use std::fs;

pub fn list_crash_reports(pack_id: &str) -> Vec<CrashReportInfo> {
    let inst = paths::instance_dir(pack_id);
    let mut files = Vec::new();

    for subdir in ["crash-reports", "logs"] {
        let dir = inst.join(subdir);
        if let Ok(entries) = fs::read_dir(&dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                let name = entry.file_name().to_string_lossy().to_string();
                if (subdir == "crash-reports" && name.ends_with(".txt"))
                    || (subdir == "logs" && name == "latest.log")
                {
                    if let Ok(meta) = entry.metadata() {
                        let modified = meta
                            .modified()
                            .ok()
                            .map(|t| {
                                let dt: chrono::DateTime<chrono::Utc> = t.into();
                                dt.to_rfc3339()
                            })
                            .unwrap_or_default();
                        files.push((modified, name, path));
                    }
                }
            }
        }
    }

    files.sort_by(|a, b| b.0.cmp(&a.0));
    files
        .into_iter()
        .take(10)
        .filter_map(|(modified_at, filename, path)| {
            let content = fs::read_to_string(&path).ok()?;
            let (summary, likely_causes) = analyze_crash_text(&content);
            let excerpt: String = content.lines().take(120).collect::<Vec<_>>().join("\n");
            Some(CrashReportInfo {
                filename,
                path: path.to_string_lossy().to_string(),
                modified_at,
                summary,
                likely_causes,
                raw_excerpt: excerpt,
            })
        })
        .collect()
}

pub fn analyze_crash_text(text: &str) -> (String, Vec<String>) {
    let lower = text.to_lowercase();
    let mut causes: Vec<String> = Vec::new();

    if lower.contains("outofmemoryerror") || lower.contains("java heap space") {
        causes.push(
            "Out of memory: Increase the allocated RAM slider inside Profiles & Settings (try +1–2 GB)."
                .into(),
        );
    }
    if lower.contains("missing or unsupported mandatory dependencies")
        || lower.contains("modloadingexception")
        || lower.contains("requires mod")
    {
        causes.push(
            "Missing or mismatched mod dependency: Run Verify/Repair and check the Mods tab conflict scanner."
                .into(),
        );
    }
    if lower.contains("unsupportedclassversionerror") || lower.contains("compiled by a more recent version of the java runtime") {
        causes.push(
            "Wrong Java version: This modpack needs a newer portable Java runtime (17 or 21). Re-launch to auto-provision."
                .into(),
        );
    }
    if lower.contains("glx") || lower.contains("pixel format not accelerated") || lower.contains("glfw error") {
        causes.push(
            "Graphics/driver failure: Update your GPU driver or launch in Safe Mode to disable shaders."
                .into(),
        );
    }
    if lower.contains("mixinapplyerror") || lower.contains("mixin transformation failed") {
        causes.push(
            "Mod mixin conflict: Two mods patched the same game class. Try Safe Mode to isolate optional mods."
                .into(),
        );
    }
    if lower.contains("address already in use") || lower.contains("connection refused") {
        causes.push(
            "Network/server connection error: Use the Network Diagnostics button beside the server badge."
                .into(),
        );
    }

    let summary = if let Some(first) = causes.first() {
        first.clone()
    } else if text.contains("---- Minecraft Crash Report ----") {
        "Unexpected Minecraft crash detected. Share this log in FatGoats Discord for quick triage."
            .into()
    } else {
        "Log file captured. No critical crash signatures detected."
            .into()
    };

    if causes.is_empty() {
        causes.push("No known automatic signature matched — copy or upload the excerpt below to Discord.".into());
    }

    (summary, causes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_oom_and_mixin_causes() {
        let log = "java.lang.OutOfMemoryError: Java heap space\nMixinApplyError: failed";
        let (summary, causes) = analyze_crash_text(log);
        assert!(summary.contains("Out of memory"));
        assert_eq!(causes.len(), 2);
    }
}
