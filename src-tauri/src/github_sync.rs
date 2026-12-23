use crate::models::{
    AdminSession, GitHubIssueItem, GitHubReleaseItem, GitHubRepoActivity, GitHubRepoDetails,
    LauncherManifest, ManifestFile, REPO_NAME, REPO_OWNER,
};
use crate::security;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use serde_json::json;

pub fn parse_github_repo_slug(input: &str) -> Option<(String, String)> {
    let trimmed = input.trim().trim_end_matches('/').trim_end_matches(".git");
    let cleaned = trimmed
        .strip_prefix("https://github.com/")
        .or_else(|| trimmed.strip_prefix("http://github.com/"))
        .or_else(|| trimmed.strip_prefix("github.com/"))
        .unwrap_or(trimmed);
    let parts: Vec<&str> = cleaned.split('/').filter(|s| !s.is_empty()).collect();
    if parts.len() >= 2 {
        Some((parts[0].to_string(), parts[1].to_string()))
    } else {
        None
    }
}

/// Auto-pulls metadata, icon/hero images, latest release assets with SHA-256 checksums,
/// changelogs, and open issues/bugs from any public GitHub repository URL.
pub async fn auto_pull_github_repo(repo_url: &str) -> Result<GitHubRepoDetails, String> {
    let (owner, repo) = parse_github_repo_slug(repo_url)
        .ok_or("Enter a valid GitHub URL like https://github.com/owner/repo")?;
    let slug = format!("{owner}/{repo}");

    let mut headers = reqwest::header::HeaderMap::new();
    headers.insert(
        reqwest::header::ACCEPT,
        reqwest::header::HeaderValue::from_static("application/vnd.github+json"),
    );
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .user_agent("FatGoats-Launcher/1.1")
        .default_headers(headers)
        .build()
        .map_err(|e| e.to_string())?;

    let token = security::get_github_token();
    let repo_req = client.get(format!("https://api.github.com/repos/{slug}"));
    let repo_req = if let Some(t) = &token {
        repo_req.bearer_auth(t)
    } else {
        repo_req
    };
    let repo_resp = repo_req
        .send()
        .await
        .map_err(|e| format!("Failed reaching GitHub API: {e}"))?;
    if !repo_resp.status().is_success() {
        let hint = if repo_resp.status() == reqwest::StatusCode::NOT_FOUND && token.is_none() {
            " This repo may be private — connect a GitHub token above (with read access to it) or make the repo public."
        } else if repo_resp.status() == reqwest::StatusCode::NOT_FOUND {
            " Check that the repo URL is spelled right and your connected GitHub token has access to it."
        } else {
            ""
        };
        return Err(format!(
            "GitHub repo '{slug}' could not be loaded (HTTP {}).{hint}",
            repo_resp.status()
        ));
    }
    let repo_val: serde_json::Value = repo_resp.json().await.map_err(|e| e.to_string())?;

    let name = repo_val["name"]
        .as_str()
        .unwrap_or(&repo)
        .replace('-', " ")
        .replace('_', " ");
    let description = repo_val["description"]
        .as_str()
        .unwrap_or("")
        .to_string();
    let html_url = repo_val["html_url"]
        .as_str()
        .unwrap_or(&format!("https://github.com/{slug}"))
        .to_string();
    let avatar_url = repo_val["owner"]["avatar_url"]
        .as_str()
        .unwrap_or("")
        .to_string();
    let hero_image_url = format!("https://opengraph.githubassets.com/1/{slug}");

    // Fetch releases
    let rel_req = client.get(format!("https://api.github.com/repos/{slug}/releases?per_page=8"));
    let rel_req = if let Some(t) = &token {
        rel_req.bearer_auth(t)
    } else {
        rel_req
    };
    let releases_raw: Vec<serde_json::Value> = match rel_req.send().await {
        Ok(r) if r.status().is_success() => r.json().await.unwrap_or_default(),
        _ => Vec::new(),
    };

    let releases: Vec<GitHubReleaseItem> = releases_raw
        .iter()
        .map(|rv| GitHubReleaseItem {
            tag_name: rv["tag_name"].as_str().unwrap_or("").to_string(),
            name: rv["name"]
                .as_str()
                .unwrap_or(rv["tag_name"].as_str().unwrap_or(""))
                .to_string(),
            body: rv["body"].as_str().unwrap_or("").to_string(),
            published_at: rv["published_at"].as_str().unwrap_or("").to_string(),
            html_url: rv["html_url"].as_str().unwrap_or("").to_string(),
            prerelease: rv["prerelease"].as_bool().unwrap_or(false),
        })
        .collect();

    let mut latest_tag = String::new();
    let mut latest_version = "1.0.0".to_string();
    let mut changelog = String::new();
    let mut files = Vec::new();
    let mut detected_executable = String::new();
    let mut has_jar = false;

    if let Some(latest) = releases_raw.first() {
        latest_tag = latest["tag_name"].as_str().unwrap_or("").to_string();
        latest_version = latest_tag
            .trim_start_matches('v')
            .trim_start_matches('V')
            .to_string();
        if latest_version.is_empty() {
            latest_version = "1.0.0".to_string();
        }
        changelog = latest["body"].as_str().unwrap_or("").to_string();

        if let Some(assets) = latest["assets"].as_array() {
            for a in assets {
                let asset_name = a["name"].as_str().unwrap_or("").to_string();
                let lower = asset_name.to_lowercase();
                let url = a["browser_download_url"].as_str().unwrap_or("").to_string();
                let size = a["size"].as_u64().unwrap_or(0);
                let digest_raw = a["digest"].as_str().unwrap_or("");
                let sha256 = digest_raw
                    .strip_prefix("sha256:")
                    .unwrap_or(digest_raw)
                    .to_string();

                let (path, kind) = if lower.ends_with(".jar") {
                    has_jar = true;
                    (format!("mods/{asset_name}"), "mod".to_string())
                } else if lower.ends_with(".exe") {
                    if detected_executable.is_empty() || !lower.contains("setup") {
                        detected_executable = asset_name.clone();
                    }
                    (asset_name.clone(), "binary".to_string())
                } else if lower.ends_with(".zip") {
                    (asset_name.clone(), "archive".to_string())
                } else if lower.ends_with(".msi") {
                    (asset_name.clone(), "binary".to_string())
                } else {
                    (asset_name.clone(), "asset".to_string())
                };

                files.push(ManifestFile {
                    path,
                    url,
                    sha256,
                    size,
                    optional: false,
                    kind,
                    description: format!("Pulled from {slug} {latest_tag}"),
                });
            }
        }
    }

    let suggested_kind = if has_jar
        || repo.to_lowercase().contains("forge")
        || repo.to_lowercase().contains("fabric")
        || repo.to_lowercase().contains("mod")
        || description.to_lowercase().contains("minecraft")
    {
        "minecraft".to_string()
    } else if description.to_lowercase().contains("game") {
        "game".to_string()
    } else {
        "app".to_string()
    };

    // Fetch recent issues / bugs
    let issues = fetch_repo_issues_internal(&client, &slug, token.as_deref()).await;

    Ok(GitHubRepoDetails {
        slug,
        name,
        description,
        html_url,
        icon_url: avatar_url,
        hero_image_url,
        latest_version,
        latest_tag,
        changelog,
        suggested_kind,
        files,
        detected_executable,
        releases,
        issues,
    })
}

pub async fn fetch_repo_activity(repo_url_or_slug: &str) -> Result<GitHubRepoActivity, String> {
    let (owner, repo) = parse_github_repo_slug(repo_url_or_slug)
        .ok_or("No valid GitHub repository linked to this item.")?;
    let slug = format!("{owner}/{repo}");
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(12))
        .user_agent("FatGoats-Launcher/1.1")
        .build()
        .map_err(|e| e.to_string())?;
    let token = security::get_github_token();

    let rel_req = client.get(format!("https://api.github.com/repos/{slug}/releases?per_page=10"));
    let rel_req = if let Some(t) = &token {
        rel_req.bearer_auth(t)
    } else {
        rel_req
    };
    let releases_raw: Vec<serde_json::Value> = match rel_req.send().await {
        Ok(r) if r.status().is_success() => r.json().await.unwrap_or_default(),
        _ => Vec::new(),
    };
    let releases = releases_raw
        .iter()
        .map(|rv| GitHubReleaseItem {
            tag_name: rv["tag_name"].as_str().unwrap_or("").to_string(),
            name: rv["name"]
                .as_str()
                .unwrap_or(rv["tag_name"].as_str().unwrap_or(""))
                .to_string(),
            body: rv["body"].as_str().unwrap_or("").to_string(),
            published_at: rv["published_at"].as_str().unwrap_or("").to_string(),
            html_url: rv["html_url"].as_str().unwrap_or("").to_string(),
            prerelease: rv["prerelease"].as_bool().unwrap_or(false),
        })
        .collect();

    let issues = fetch_repo_issues_internal(&client, &slug, token.as_deref()).await;
    let open_bugs_count = issues.iter().filter(|i| i.state == "open").count();

    Ok(GitHubRepoActivity {
        repo_slug: slug,
        releases,
        issues,
        open_bugs_count,
    })
}

async fn fetch_repo_issues_internal(
    client: &reqwest::Client,
    slug: &str,
    token: Option<&str>,
) -> Vec<GitHubIssueItem> {
    let req = client.get(format!(
        "https://api.github.com/repos/{slug}/issues?state=all&per_page=15"
    ));
    let req = if let Some(t) = token {
        req.bearer_auth(t)
    } else {
        req
    };
    let raw: Vec<serde_json::Value> = match req.send().await {
        Ok(r) if r.status().is_success() => r.json().await.unwrap_or_default(),
        _ => return Vec::new(),
    };
    raw.into_iter()
        .filter(|item| item.get("pull_request").is_none())
        .map(|item| GitHubIssueItem {
            number: item["number"].as_u64().unwrap_or(0),
            title: item["title"].as_str().unwrap_or("").to_string(),
            state: item["state"].as_str().unwrap_or("open").to_string(),
            labels: item["labels"]
                .as_array()
                .map(|arr| {
                    arr.iter()
                        .filter_map(|l| l["name"].as_str().map(String::from))
                        .collect()
                })
                .unwrap_or_default(),
            author: item["user"]["login"].as_str().unwrap_or("user").to_string(),
            created_at: item["created_at"].as_str().unwrap_or("").to_string(),
            html_url: item["html_url"].as_str().unwrap_or("").to_string(),
            comments: item["comments"].as_u64().unwrap_or(0),
        })
        .collect()
}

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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_github_urls_and_slugs() {
        assert_eq!(
            parse_github_repo_slug("https://github.com/youngtoaster/fatgoats-tcg-forge/"),
            Some(("youngtoaster".into(), "fatgoats-tcg-forge".into()))
        );
        assert_eq!(
            parse_github_repo_slug("youngtoaster/FatGoats-Launcher.git"),
            Some(("youngtoaster".into(), "FatGoats-Launcher".into()))
        );
        assert_eq!(parse_github_repo_slug("not-a-repo"), None);
    }
}
