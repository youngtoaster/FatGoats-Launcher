use crate::models::{
    AdminSession, LauncherManifest, REPO_NAME, REPO_OWNER,
};
use crate::security;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use serde_json::json;

/// Authenticates an admin token via GitHub API and resolves role from the live manifest.
pub async fn verify_admin_token(
    token: &str,
    manifest: &LauncherManifest,
    persist: bool,
) -> Result<AdminSession, String> {
    let client = reqwest::Client::builder()
        .user_agent("FatGoats-Launcher/1.0")
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get("https://api.github.com/user")
        .bearer_auth(token.trim())
        .send()
        .await
        .map_err(|e| format!("GitHub authentication failed: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("GitHub rejected token (HTTP {}).", resp.status()));
    }

    let user: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    let username = user["login"]
        .as_str()
        .ok_or("Missing GitHub username")?
        .to_string();
    let avatar_url = user["avatar_url"].as_str().unwrap_or("").to_string();

    // Check role in manifest admins list; repository owner always gets "owner".
    let role = if username.eq_ignore_ascii_case(REPO_OWNER) {
        "owner".to_string()
    } else if let Some(entry) = manifest
        .admins
        .iter()
        .find(|a| a.github_username.eq_ignore_ascii_case(&username))
    {
        entry.role.clone()
    } else {
        // Also check push access on repo
        let repo_resp = client
            .get(format!("https://api.github.com/repos/{REPO_OWNER}/{REPO_NAME}"))
            .bearer_auth(token.trim())
            .send()
            .await;
        if let Ok(r) = repo_resp {
            if let Ok(rv) = r.json::<serde_json::Value>().await {
                if rv.pointer("/permissions/admin").and_then(|v| v.as_bool()) == Some(true) {
                    "owner".to_string()
                } else if rv.pointer("/permissions/push").and_then(|v| v.as_bool()) == Some(true) {
                    "editor".to_string()
                } else {
                    "viewer".to_string()
                }
            } else {
                "viewer".to_string()
            }
        } else {
            "viewer".to_string()
        }
    };

    if persist {
        security::set_github_token(token)?;
    }

    Ok(AdminSession {
        authenticated: role == "owner" || role == "editor",
        github_username: username,
        avatar_url,
        role,
    })
}

/// Publishes manifest.json (or manifest-beta.json) and saves a rollback snapshot under manifests/history/.
pub async fn publish_manifest_to_github(
    manifest: &LauncherManifest,
    channel: &str,
    commit_message: &str,
) -> Result<String, String> {
    let token = security::get_github_token()
        .ok_or("No admin GitHub token stored in Windows Credential Manager. Sign in first.")?;

    let target_path = if channel.eq_ignore_ascii_case("beta") {
        "manifest-beta.json"
    } else {
        "manifest.json"
    };
    let json_pretty = serde_json::to_string_pretty(manifest).map_err(|e| e.to_string())?;

    // Save rollback snapshot first
    let snap_path = format!(
        "manifests/history/{}-{}.json",
        channel,
        manifest.manifest_version.replace(' ', "-")
    );
    let _ = put_repo_file(
        &token,
        &snap_path,
        json_pretty.as_bytes(),
        &format!("chore(snapshot): archive {channel} manifest {}", manifest.manifest_version),
    )
    .await;

    put_repo_file(&token, target_path, json_pretty.as_bytes(), commit_message).await?;
    Ok(format!(
        "Published {target_path} (v{}) to {REPO_OWNER}/{REPO_NAME}.",
        manifest.manifest_version
    ))
}

/// Uploads a local file (mod jar, image, zip archive) straight to the repo using GitHub Contents API.
pub async fn upload_asset_to_github(
    local_path: &str,
    repo_rel_path: &str,
    commit_message: &str,
) -> Result<String, String> {
    let token = security::get_github_token()
        .ok_or("No admin GitHub token stored. Sign in first.")?;
    let bytes = std::fs::read(local_path)
        .map_err(|e| format!("Failed reading {local_path}: {e}"))?;
    if bytes.len() > 95 * 1024 * 1024 {
        return Err(
            "File exceeds 95 MB GitHub Git limit. Upload large binaries as a GitHub Release asset instead."
                .into(),
        );
    }
    put_repo_file(&token, repo_rel_path, &bytes, commit_message).await?;
    Ok(format!(
        "https://raw.githubusercontent.com/{REPO_OWNER}/{REPO_NAME}/main/{repo_rel_path}"
    ))
}

/// Fetches a historical manifest snapshot for instant rollback inside Admin Studio.
pub async fn fetch_history_snapshot(snapshot_path: &str) -> Result<LauncherManifest, String> {
    let url = format!(
        "https://raw.githubusercontent.com/{REPO_OWNER}/{REPO_NAME}/main/{}",
        snapshot_path.trim_start_matches('/')
    );
    let resp = reqwest::Client::new()
        .get(&url)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("Snapshot not found (HTTP {}).", resp.status()));
    }
    resp.json::<LauncherManifest>()
        .await
        .map_err(|e| format!("Invalid snapshot JSON: {e}"))
}

/// Posts player bug report / suggestion straight to Discord webhook (if configured) or returns GitHub Issue URL.
pub async fn submit_feedback(
    webhook_url: &str,
    title: &str,
    category: &str,
    message: &str,
    crash_excerpt: Option<&str>,
) -> Result<String, String> {
    if !webhook_url.trim().is_empty() && webhook_url.starts_with("https://discord.com/api/webhooks/") {
        let mut desc = message.to_string();
        if let Some(excerpt) = crash_excerpt {
            if !excerpt.trim().is_empty() {
                let truncated: String = excerpt.chars().take(900).collect();
                desc.push_str(&format!("\n\n**Crash Log Excerpt:**\n```\n{truncated}\n```"));
            }
        }
        let resp = reqwest::Client::new()
            .post(webhook_url.trim())
            .json(&json!({
                "username": "FatGoats Launcher Feedback",
                "embeds": [{
                    "title": format!("[{category}] {title}"),
                    "description": desc,
                    "color": 0xF0A52B
                }]
            }))
            .send()
            .await
            .map_err(|e| format!("Webhook send failed: {e}"))?;
        if resp.status().is_success() {
            return Ok("Sent directly to the FatGoats Discord team.".into());
        }
        return Err(format!("Discord webhook returned HTTP {}.", resp.status()));
    }

    let body = format!("**Category:** {category}\n\n{message}");
    let issue_url = format!(
        "https://github.com/{REPO_OWNER}/{REPO_NAME}/issues/new?title={}&body={}",
        urlencoding::encode(title),
        urlencoding::encode(&body)
    );
    Ok(format!("OPEN_URL:{issue_url}"))
}

async fn put_repo_file(
    token: &str,
    repo_path: &str,
    content: &[u8],
    message: &str,
) -> Result<(), String> {
    let clean = repo_path.trim_start_matches('/');
    let api_url = format!("https://api.github.com/repos/{REPO_OWNER}/{REPO_NAME}/contents/{clean}");
    let client = reqwest::Client::builder()
        .user_agent("FatGoats-Launcher/1.0")
        .build()
        .map_err(|e| e.to_string())?;

    // Fetch existing SHA if the file already exists
    let existing_sha = match client.get(&api_url).bearer_auth(token).send().await {
        Ok(r) if r.status().is_success() => r
            .json::<serde_json::Value>()
            .await
            .ok()
            .and_then(|v| v["sha"].as_str().map(String::from)),
        _ => None,
    };

    let mut payload = json!({
        "message": message,
        "content": BASE64.encode(content),
        "branch": "main"
    });
    if let Some(sha) = existing_sha {
        payload["sha"] = json!(sha);
    }

    let resp = client
        .put(&api_url)
        .bearer_auth(token)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("GitHub upload failed: {e}"))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("GitHub API error ({status}): {body}"));
    }
    Ok(())
}
