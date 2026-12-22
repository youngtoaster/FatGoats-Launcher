/// Parses custom `fatgoats://launch/<pack-id>` URIs into a pack ID.
pub fn parse_protocol_uri(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if !trimmed.to_lowercase().starts_with("fatgoats://") {
        return None;
    }
    let parsed = url::Url::parse(trimmed).ok()?;
    let host = parsed.host_str().unwrap_or("").to_lowercase();
    let seg = parsed.path().trim_matches('/').to_string();
    if host == "launch" && !seg.is_empty() {
        return Some(seg);
    }
    if !host.is_empty() && seg.is_empty() && host != "open" {
        return Some(host);
    }
    None
}

/// Ensures HKCU\Software\Classes\fatgoats is registered on Windows even for portable runs.
#[cfg(target_os = "windows")]
pub fn register_windows_protocol() {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let Ok(exe) = std::env::current_exe() else {
        return;
    };
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    if let Ok((key, _)) = hkcu.create_subkey(r"Software\Classes\fatgoats") {
        let _ = key.set_value("", &"URL:FatGoats Launcher Protocol");
        let _ = key.set_value("URL Protocol", &"");
        if let Ok((cmd_key, _)) = key.create_subkey(r"shell\open\command") {
            let cmd = format!("\"{}\" \"%1\"", exe.display());
            let _ = cmd_key.set_value("", &cmd);
        }
    }
}

#[cfg(not(target_os = "windows"))]
pub fn register_windows_protocol() {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_launch_deep_links() {
        assert_eq!(
            parse_protocol_uri("fatgoats://launch/fatgoats-tcg"),
            Some("fatgoats-tcg".into())
        );
        assert_eq!(parse_protocol_uri("https://discord.gg/fUhVgUEU4Q"), None);
    }
}
