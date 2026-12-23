use serde::{Deserialize, Serialize};
use std::collections::HashMap;

pub const REPO_OWNER: &str = "youngtoaster";
pub const REPO_NAME: &str = "FatGoats-Launcher";
pub const STABLE_MANIFEST_URL: &str =
    "https://raw.githubusercontent.com/youngtoaster/FatGoats-Launcher/main/manifest.json";
pub const BETA_MANIFEST_URL: &str =
    "https://raw.githubusercontent.com/youngtoaster/FatGoats-Launcher/main/manifest-beta.json";
pub const DISCORD_INVITE_URL: &str = "https://discord.gg/fUhVgUEU4Q";
pub const LAUNCHER_VERSION: &str = env!("CARGO_PKG_VERSION");

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherMeta {
    pub latest_version: String,
    pub min_supported_version: String,
    pub releases_url: String,
    pub discord_url: String,
    #[serde(default)]
    pub discord_invite_code: String,
    #[serde(default)]
    pub issues_url: String,
    #[serde(default)]
    pub discord_webhook_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ThemeConfig {
    #[serde(default = "default_theme_name")]
    pub active: String,
    #[serde(default)]
    pub seasonal_banner: String,
}

fn default_theme_name() -> String {
    "default".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct MaintenanceState {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdminEntry {
    pub github_username: String,
    pub display_name: String,
    pub role: String, // "owner" | "editor"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BroadcastAlert {
    pub id: String,
    pub title: String,
    pub message: String,
    pub severity: String, // "info" | "warning" | "critical"
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewsItem {
    pub id: String,
    pub title: String,
    pub summary: String,
    pub body: String,
    pub date: String,
    pub category: String,
    #[serde(default)]
    pub pack_id: Option<String>,
    #[serde(default)]
    pub image_url: Option<String>,
    #[serde(default)]
    pub video_url: Option<String>,
    #[serde(default)]
    pub countdown_to: Option<String>,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub pinned: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommunityEvent {
    pub id: String,
    pub title: String,
    pub description: String,
    pub start_at: String,
    #[serde(default)]
    pub pack_id: Option<String>,
    #[serde(default)]
    pub rules: String,
    #[serde(default)]
    pub discord_url: String,
    pub kind: String, // "tournament" | "community" | "wipe"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManifestHistoryEntry {
    pub version: String,
    pub published_at: String,
    pub published_by: String,
    pub channel: String,
    pub summary: String,
    pub snapshot_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct RecommendedSpecs {
    #[serde(default)]
    pub min_ram_mb: u64,
    #[serde(default)]
    pub recommended_ram_mb: u64,
    #[serde(default)]
    pub disk_space_mb: u64,
    #[serde(default)]
    pub cpu_hint: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MinecraftConfig {
    pub mc_version: String,
    pub loader: String, // "forge" | "neoforge" | "fabric" | "quilt" | "vanilla"
    #[serde(default)]
    pub loader_version: String,
    #[serde(default = "default_java_major")]
    pub java_major: u32,
    #[serde(default)]
    pub server_address: String,
    #[serde(default = "default_mc_port")]
    pub server_port: u16,
    #[serde(default)]
    pub jvm_args: String,
}

fn default_java_major() -> u32 {
    17
}

fn default_mc_port() -> u16 {
    25565
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenericGameConfig {
    pub executable: String,
    #[serde(default)]
    pub args: Vec<String>,
    #[serde(default)]
    pub working_dir: String,
    #[serde(default)]
    pub archive_format: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManifestFile {
    pub path: String,
    pub url: String,
    pub sha256: String,
    pub size: u64,
    #[serde(default)]
    pub optional: bool,
    #[serde(default = "default_file_kind")]
    pub kind: String, // "mod" | "shader" | "resourcepack" | "config" | "asset" | "binary" | "archive"
    #[serde(default)]
    pub description: String,
}

fn default_file_kind() -> String {
    "mod".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackEntry {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub tagline: String,
    #[serde(default)]
    pub description: String,
    pub kind: String, // "minecraft" | "game" | "app" | "generic"
    pub version: String,
    #[serde(default)]
    pub github_repo: String,
    #[serde(default = "default_accent")]
    pub accent_color: String,
    #[serde(default)]
    pub secondary_color: String,
    #[serde(default)]
    pub hero_image_url: String,
    #[serde(default)]
    pub hero_video_url: String,
    #[serde(default)]
    pub icon_url: String,
    #[serde(default)]
    pub logo_url: String,
    #[serde(default)]
    pub sort_order: i32,
    #[serde(default)]
    pub hidden: bool,
    #[serde(default)]
    pub featured: bool,
    #[serde(default)]
    pub supports_beta: bool,
    #[serde(default = "default_launch_mode")]
    pub default_launch_mode: String, // "auto-join" | "main-menu"
    #[serde(default)]
    pub maintenance: MaintenanceState,
    #[serde(default)]
    pub recommended_specs: RecommendedSpecs,
    #[serde(default)]
    pub minecraft: Option<MinecraftConfig>,
    #[serde(default)]
    pub generic: Option<GenericGameConfig>,
    #[serde(default)]
    pub files: Vec<ManifestFile>,
    #[serde(default)]
    pub changelog: String,
}

fn default_accent() -> String {
    "#F0A52B".to_string()
}

fn default_launch_mode() -> String {
    "main-menu".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherManifest {
    pub schema_version: u32,
    pub manifest_version: String,
    pub channel: String,
    pub updated_at: String,
    #[serde(default)]
    pub published_by: String,
    pub launcher: LauncherMeta,
    #[serde(default)]
    pub theme: ThemeConfig,
    #[serde(default)]
    pub maintenance: MaintenanceState,
    #[serde(default)]
    pub admins: Vec<AdminEntry>,
    #[serde(default)]
    pub broadcast_alert: Option<BroadcastAlert>,
    #[serde(default)]
    pub news: Vec<NewsItem>,
    #[serde(default)]
    pub events: Vec<CommunityEvent>,
    #[serde(default)]
    pub history: Vec<ManifestHistoryEntry>,
    #[serde(default)]
    pub packs: Vec<PackEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherSettings {
    pub allocated_ram_mb: u64,
    pub auto_optimize_jvm: bool,
    pub jvm_preset: String, // "aikar" | "zgc" | "custom"
    pub custom_jvm_args: String,
    pub bandwidth_limit_kbps: u64, // 0 = unlimited
    pub tray_on_launch: String, // "minimize" | "close" | "keep"
    pub restore_on_exit: bool,
    pub sound_enabled: bool,
    pub cloud_keybind_sync: bool,
    pub discord_rpc_enabled: bool,
    pub auto_check_updates: bool,
    pub global_channel: String, // "stable" | "beta"
    pub pack_channels: HashMap<String, String>,
    pub optional_mods_enabled: HashMap<String, Vec<String>>,
    pub microsoft_client_id: String,
    #[serde(default)]
    pub discord_client_id: String,
    #[serde(default)]
    pub google_client_id: String,
}

impl Default for LauncherSettings {
    fn default() -> Self {
        Self {
            allocated_ram_mb: 4096,
            auto_optimize_jvm: true,
            jvm_preset: "aikar".to_string(),
            custom_jvm_args: String::new(),
            bandwidth_limit_kbps: 0,
            tray_on_launch: "minimize".to_string(),
            restore_on_exit: true,
            sound_enabled: true,
            cloud_keybind_sync: true,
            discord_rpc_enabled: true,
            auto_check_updates: true,
            global_channel: "stable".to_string(),
            pack_channels: HashMap::new(),
            optional_mods_enabled: HashMap::new(),
            microsoft_client_id: String::new(),
            discord_client_id: String::new(),
            google_client_id: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemSpecs {
    pub total_ram_mb: u64,
    pub available_ram_mb: u64,
    pub recommended_ram_mb: u64,
    pub free_disk_mb: u64,
    pub cpu_brand: String,
    pub cpu_cores: usize,
    pub os_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreFlightReport {
    pub ok: bool,
    pub warnings: Vec<String>,
    pub system: SystemSpecs,
    pub required_disk_mb: u64,
    pub recommended_ram_mb: u64,
    pub min_ram_mb: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgress {
    pub pack_id: String,
    pub status: String, // "checking" | "downloading" | "paused" | "verifying" | "cleaning" | "complete" | "error" | "cancelled"
    pub current_file: String,
    pub files_completed: usize,
    pub files_total: usize,
    pub bytes_downloaded: u64,
    pub bytes_total: u64,
    pub speed_bps: u64,
    pub eta_seconds: u64,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeltaPlan {
    pub pack_id: String,
    pub to_download: Vec<ManifestFile>,
    pub to_remove: Vec<String>,
    pub up_to_date: usize,
    pub total_download_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerPlayerSample {
    pub name: String,
    pub id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerStatus {
    pub online: bool,
    pub address: String,
    pub port: u16,
    pub ping_ms: u64,
    pub players_online: u32,
    pub players_max: u32,
    pub player_sample: Vec<ServerPlayerSample>,
    pub motd: String,
    pub version_name: String,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkDiagnostics {
    pub host: String,
    pub port: u16,
    pub tcp_reachable: bool,
    pub avg_latency_ms: f64,
    pub min_latency_ms: f64,
    pub max_latency_ms: f64,
    pub packet_loss_percent: f64,
    pub samples_ms: Vec<Option<u64>>,
    pub diagnosis: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConflictIssue {
    pub severity: String, // "error" | "warning"
    pub kind: String,     // "duplicate" | "missing-dependency" | "loader-mismatch" | "parse-warning"
    pub mod_id: String,
    pub message: String,
    pub files: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CrashReportInfo {
    pub filename: String,
    pub path: String,
    pub modified_at: String,
    pub summary: String,
    pub likely_causes: Vec<String>,
    pub raw_excerpt: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MinecraftAccount {
    pub uuid: String,
    pub username: String,
    pub skin_head_url: String,
    pub expires_at: i64,
    pub is_offline_dev: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceCodePrompt {
    pub user_code: String,
    pub device_code: String,
    pub verification_uri: String,
    pub expires_in: u64,
    pub interval: u64,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_name: String,
    pub release_notes: String,
    pub download_url: Option<String>,
    pub asset_name: Option<String>,
    pub asset_size: u64,
    pub html_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdminSession {
    pub authenticated: bool,
    pub github_username: String,
    pub avatar_url: String,
    pub role: String, // "owner" | "editor" | "viewer"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalAssetFile {
    pub name: String,
    pub path: String,
    pub size: u64,
    pub kind: String, // "shader" | "resourcepack" | "screenshot" | "world" | "mod"
    pub modified_at: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchOutcome {
    pub launched: bool,
    pub pid: Option<u32>,
    pub command_preview: String,
    pub message: String,
    pub java_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledPackState {
    pub pack_id: String,
    pub version: String,
    pub installed_at: String,
    pub github_tag: String,
    pub file_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppUpdateStatus {
    pub pack_id: String,
    pub installed: bool,
    pub installed_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub source: String, // "manifest" | "github" | "up-to-date"
    pub release_notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitHubReleaseItem {
    pub tag_name: String,
    pub name: String,
    pub body: String,
    pub published_at: String,
    pub html_url: String,
    pub prerelease: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitHubIssueItem {
    pub number: u64,
    pub title: String,
    pub state: String,
    pub labels: Vec<String>,
    pub author: String,
    pub created_at: String,
    pub html_url: String,
    pub comments: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitHubRepoDetails {
    pub slug: String,
    pub name: String,
    pub description: String,
    pub html_url: String,
    pub icon_url: String,
    pub hero_image_url: String,
    pub latest_version: String,
    pub latest_tag: String,
    pub changelog: String,
    pub suggested_kind: String, // "minecraft" | "game" | "app"
    pub files: Vec<ManifestFile>,
    pub detected_executable: String,
    pub releases: Vec<GitHubReleaseItem>,
    pub issues: Vec<GitHubIssueItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitHubRepoActivity {
    pub repo_slug: String,
    pub releases: Vec<GitHubReleaseItem>,
    pub issues: Vec<GitHubIssueItem>,
    pub open_bugs_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoaderVersionsResult {
    pub loader: String,
    pub mc_version: String,
    pub versions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SocialAccount {
    pub provider: String, // "discord" | "google"
    pub id: String,
    pub display_name: String,
    pub email: String,
    pub avatar_url: String,
}
