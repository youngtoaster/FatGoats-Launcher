use crate::models::{DeviceCodePrompt, MinecraftAccount};
use crate::security;
use serde_json::json;

/// Starts Microsoft OAuth 2.0 Device Code flow using the admin-configured Azure App Client ID.
/// No client secret is embedded in the desktop binary.
pub async fn start_ms_device_code(client_id: &str) -> Result<DeviceCodePrompt, String> {
    let cid = client_id.trim();
    if cid.is_empty() {
        return Err(
            "Configure your Microsoft Azure Application Client ID in Settings > Account before signing in, or use offline dev mode for local testing."
                .into(),
        );
    }

    let client = reqwest::Client::new();
    let resp = client
        .post("https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode")
        .form(&[
            ("client_id", cid),
            ("scope", "XboxLive.signin offline_access"),
        ])
        .send()
        .await
        .map_err(|e| format!("Microsoft OAuth request failed: {e}"))?;

    let val: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    if let Some(err) = val.get("error_description").and_then(|v| v.as_str()) {
        return Err(err.to_string());
    }

    Ok(DeviceCodePrompt {
        user_code: val["user_code"].as_str().unwrap_or_default().to_string(),
        device_code: val["device_code"].as_str().unwrap_or_default().to_string(),
        verification_uri: val["verification_uri"]
            .as_str()
            .unwrap_or("https://www.microsoft.com/link")
            .to_string(),
        expires_in: val["expires_in"].as_u64().unwrap_or(900),
        interval: val["interval"].as_u64().unwrap_or(5),
        message: val["message"]
            .as_str()
            .unwrap_or("Open microsoft.com/link and enter the code above.")
            .to_string(),
    })
}

/// Polls Microsoft OAuth once, then exchanges MS -> Xbox Live -> XSTS -> Minecraft Services token.
pub async fn poll_ms_device_code(
    client_id: &str,
    device_code: &str,
) -> Result<Option<MinecraftAccount>, String> {
    let client = reqwest::Client::new();
    let token_resp = client
        .post("https://login.microsoftonline.com/consumers/oauth2/v2.0/token")
        .form(&[
            ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
            ("client_id", client_id.trim()),
            ("device_code", device_code),
        ])
        .send()
        .await
        .map_err(|e| e.to_string())?;

    let token_val: serde_json::Value = token_resp.json().await.map_err(|e| e.to_string())?;
    if let Some(err) = token_val.get("error").and_then(|v| v.as_str()) {
        if err == "authorization_pending" || err == "slow_down" {
            return Ok(None);
        }
        return Err(token_val["error_description"]
            .as_str()
            .unwrap_or(err)
            .to_string());
    }

    let ms_access = token_val["access_token"]
        .as_str()
        .ok_or("Missing Microsoft access token")?;
    let ms_refresh = token_val["refresh_token"].as_str().unwrap_or("");
    let account = exchange_ms_for_minecraft(&client, ms_access, ms_refresh).await?;
    Ok(Some(account))
}

async fn exchange_ms_for_minecraft(
    client: &reqwest::Client,
    ms_access: &str,
    ms_refresh: &str,
) -> Result<MinecraftAccount, String> {
    // 1. Xbox Live Authenticate
    let xbl_val: serde_json::Value = client
        .post("https://user.auth.xboxlive.com/user/authenticate")
        .json(&json!({
            "Properties": {
                "AuthMethod": "RPS",
                "SiteName": "user.auth.xboxlive.com",
                "RpsTicket": format!("d={ms_access}")
            },
            "RelyingParty": "http://auth.xboxlive.com",
            "TokenType": "JWT"
        }))
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;

    let xbl_token = xbl_val["Token"]
        .as_str()
        .ok_or("Xbox Live authentication failed")?;
    let user_hash = xbl_val["DisplayClaims"]["xui"][0]["uhs"]
        .as_str()
        .ok_or("Missing Xbox user hash")?;

    // 2. XSTS Authorize
    let xsts_val: serde_json::Value = client
        .post("https://xsts.auth.xboxlive.com/xsts/authorize")
        .json(&json!({
            "Properties": {
                "SandboxId": "RETAIL",
                "UserTokens": [xbl_token]
            },
            "RelyingParty": "rp://api.minecraftservices.com/",
            "TokenType": "JWT"
        }))
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;

    let xsts_token = xsts_val["Token"]
        .as_str()
        .ok_or("XSTS authorization failed")?;

    // 3. Minecraft Services Login
    let mc_auth: serde_json::Value = client
        .post("https://api.minecraftservices.com/authentication/login_with_xbox")
        .json(&json!({
            "identityToken": format!("XBL3.0 x={user_hash};{xsts_token}")
        }))
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;

    let mc_access = mc_auth["access_token"]
        .as_str()
        .ok_or("Minecraft Services login failed")?;
    let expires_in = mc_auth["expires_in"].as_i64().unwrap_or(86400);

    // 4. Fetch Profile
    let profile: serde_json::Value = client
        .get("https://api.minecraftservices.com/minecraft/profile")
        .bearer_auth(mc_access)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;

    let uuid = profile["id"]
        .as_str()
        .ok_or("This Microsoft account does not own Minecraft Java Edition.")?
        .to_string();
    let username = profile["name"].as_str().unwrap_or("Player").to_string();

    security::store_ms_tokens(ms_access, ms_refresh, mc_access)?;

    Ok(MinecraftAccount {
        skin_head_url: format!("https://mc-heads.net/head/{uuid}/64"),
        uuid,
        username,
        expires_at: chrono::Utc::now().timestamp() + expires_in,
        is_offline_dev: false,
    })
}

pub fn create_offline_dev_account(username: &str) -> MinecraftAccount {
    let clean: String = username
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_')
        .take(16)
        .collect();
    let name = if clean.is_empty() {
        "FatGoatsPlayer".to_string()
    } else {
        clean
    };
    let uuid = uuid::Uuid::new_v4().to_string().replace('-', "");
    MinecraftAccount {
        skin_head_url: format!("https://mc-heads.net/head/{name}/64"),
        uuid,
        username: name,
        expires_at: chrono::Utc::now().timestamp() + 86_400 * 30,
        is_offline_dev: true,
    }
}

pub fn sign_out_minecraft() -> Result<(), String> {
    security::clear_ms_tokens()
}

/// Starts a lightweight localhost OAuth2 redirect listener and returns the auth URL for Discord or Google.
pub fn build_social_oauth_url(provider: &str, client_id: &str) -> Result<String, String> {
    let cid = client_id.trim();
    if cid.is_empty() {
        return Err(format!(
            "Configure your {} OAuth Client ID in Settings > Sign-In Providers first.",
            if provider == "google" { "Google" } else { "Discord" }
        ));
    }
    let redirect = urlencoding::encode("http://127.0.0.1:42819/callback");
    if provider == "google" {
        Ok(format!(
            "https://accounts.google.com/o/oauth2/v2/auth?client_id={}&redirect_uri={}&response_type=token&scope=openid%20email%20profile",
            urlencoding::encode(cid),
            redirect
        ))
    } else {
        Ok(format!(
            "https://discord.com/oauth2/authorize?client_id={}&redirect_uri={}&response_type=token&scope=identify%20email",
            urlencoding::encode(cid),
            redirect
        ))
    }
}
