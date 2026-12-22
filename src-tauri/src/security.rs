use keyring::Entry;

const SERVICE_NAME: &str = "FatGoatsLauncher";
const KEY_GITHUB_PAT: &str = "admin_github_token";
const KEY_MS_ACCESS: &str = "ms_access_token";
const KEY_MS_REFRESH: &str = "ms_refresh_token";
const KEY_MC_ACCESS: &str = "mc_access_token";

fn entry(key: &str) -> Result<Entry, String> {
    Entry::new(SERVICE_NAME, key).map_err(|e| format!("Credential Manager error: {e}"))
}

pub fn store_secret(key: &str, value: &str) -> Result<(), String> {
    entry(key)?
        .set_password(value)
        .map_err(|e| format!("Failed to store credential '{key}': {e}"))
}

pub fn get_secret(key: &str) -> Option<String> {
    entry(key).ok()?.get_password().ok()
}

pub fn delete_secret(key: &str) -> Result<(), String> {
    match entry(key)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("Failed to delete credential '{key}': {e}")),
    }
}

pub fn set_github_token(token: &str) -> Result<(), String> {
    store_secret(KEY_GITHUB_PAT, token.trim())
}

pub fn get_github_token() -> Option<String> {
    get_secret(KEY_GITHUB_PAT).filter(|s| !s.trim().is_empty())
}

pub fn clear_github_token() -> Result<(), String> {
    delete_secret(KEY_GITHUB_PAT)
}

pub fn store_ms_tokens(ms_access: &str, ms_refresh: &str, mc_access: &str) -> Result<(), String> {
    let _ = store_secret(KEY_MS_ACCESS, ms_access);
    let _ = store_secret(KEY_MS_REFRESH, ms_refresh);
    store_secret(KEY_MC_ACCESS, mc_access)
}

#[allow(dead_code)]
pub fn get_ms_refresh_token() -> Option<String> {
    get_secret(KEY_MS_REFRESH).filter(|s| !s.trim().is_empty())
}

#[allow(dead_code)]
pub fn get_mc_access_token() -> Option<String> {
    get_secret(KEY_MC_ACCESS).filter(|s| !s.trim().is_empty())
}

pub fn clear_ms_tokens() -> Result<(), String> {
    let _ = delete_secret(KEY_MS_ACCESS);
    let _ = delete_secret(KEY_MS_REFRESH);
    delete_secret(KEY_MC_ACCESS)
}
