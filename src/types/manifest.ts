export type SeasonalTheme = 'default' | 'halloween' | 'christmas' | 'tournament';
export type ReleaseChannel = 'stable' | 'beta';
export type LaunchMode = 'auto-join' | 'main-menu';
export type LoaderType = 'forge' | 'neoforge' | 'fabric' | 'quilt' | 'vanilla';
export type AdminRole = 'owner' | 'editor' | 'viewer';

export interface LauncherMeta {
  latestVersion: string;
  minSupportedVersion: string;
  releasesUrl: string;
  discordUrl: string;
  discordInviteCode?: string;
  issuesUrl?: string;
  discordWebhookUrl?: string;
}

export interface ThemeConfig {
  active: SeasonalTheme;
  seasonalBanner?: string;
}

export interface MaintenanceState {
  enabled: boolean;
  message: string;
}

export interface AdminEntry {
  githubUsername: string;
  displayName: string;
  role: 'owner' | 'editor';
}

export interface BroadcastAlert {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  createdAt: string;
}

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  body: string;
  date: string;
  category: 'patch-notes' | 'announcement' | 'event' | string;
  packId?: string;
  imageUrl?: string;
  videoUrl?: string;
  countdownTo?: string;
  author: string;
  pinned?: boolean;
}

export interface CommunityEvent {
  id: string;
  title: string;
  description: string;
  startAt: string;
  packId?: string;
  rules: string;
  discordUrl: string;
  kind: 'tournament' | 'community' | 'wipe';
}

export interface ManifestHistoryEntry {
  version: string;
  publishedAt: string;
  publishedBy: string;
  channel: ReleaseChannel;
  summary: string;
  snapshotPath: string;
}

export interface RecommendedSpecs {
  minRamMb: number;
  recommendedRamMb: number;
  diskSpaceMb: number;
  cpuHint: string;
}

export interface MinecraftConfig {
  mcVersion: string;
  loader: LoaderType;
  loaderVersion: string;
  javaMajor: number;
  serverAddress: string;
  serverPort: number;
  jvmArgs?: string;
}

export interface GenericGameConfig {
  executable: string;
  args: string[];
  workingDir?: string;
  archiveFormat?: string;
}

export interface ManifestFile {
  path: string;
  url: string;
  sha256: string;
  size: number;
  optional: boolean;
  kind: 'mod' | 'shader' | 'resourcepack' | 'config' | 'asset' | 'binary' | 'archive';
  description?: string;
}

export type PackKind = 'minecraft' | 'game' | 'app' | 'generic';

export interface PackEntry {
  id: string;
  name: string;
  tagline: string;
  description: string;
  kind: PackKind;
  version: string;
  githubRepo?: string;
  accentColor: string;
  secondaryColor?: string;
  heroImageUrl?: string;
  heroVideoUrl?: string;
  iconUrl?: string;
  logoUrl?: string;
  sortOrder: number;
  hidden: boolean;
  featured?: boolean;
  supportsBeta: boolean;
  defaultLaunchMode: LaunchMode;
  maintenance: MaintenanceState;
  recommendedSpecs: RecommendedSpecs;
  minecraft?: MinecraftConfig;
  generic?: GenericGameConfig;
  files: ManifestFile[];
  changelog: string;
}

export interface LauncherManifest {
  schemaVersion: number;
  manifestVersion: string;
  channel: ReleaseChannel;
  updatedAt: string;
  publishedBy: string;
  launcher: LauncherMeta;
  theme: ThemeConfig;
  maintenance: MaintenanceState;
  admins: AdminEntry[];
  broadcastAlert: BroadcastAlert | null;
  news: NewsItem[];
  events: CommunityEvent[];
  history: ManifestHistoryEntry[];
  packs: PackEntry[];
}

export interface LauncherSettings {
  allocatedRamMb: number;
  autoOptimizeJvm: boolean;
  jvmPreset: 'aikar' | 'zgc' | 'custom';
  customJvmArgs: string;
  bandwidthLimitKbps: number;
  trayOnLaunch: 'minimize' | 'close' | 'keep';
  restoreOnExit: boolean;
  soundEnabled: boolean;
  cloudKeybindSync: boolean;
  discordRpcEnabled: boolean;
  autoCheckUpdates: boolean;
  globalChannel: ReleaseChannel;
  packChannels: Record<string, ReleaseChannel>;
  optionalModsEnabled: Record<string, string[]>;
  microsoftClientId: string;
  discordClientId: string;
  googleClientId: string;
}

export interface SystemSpecs {
  totalRamMb: number;
  availableRamMb: number;
  recommendedRamMb: number;
  freeDiskMb: number;
  cpuBrand: string;
  cpuCores: number;
  osName: string;
}

export interface PreFlightReport {
  ok: boolean;
  warnings: string[];
  system: SystemSpecs;
  requiredDiskMb: number;
  recommendedRamMb: number;
  minRamMb: number;
}

export interface DownloadProgress {
  packId: string;
  status: 'checking' | 'downloading' | 'paused' | 'verifying' | 'cleaning' | 'complete' | 'error' | 'cancelled';
  currentFile: string;
  filesCompleted: number;
  filesTotal: number;
  bytesDownloaded: number;
  bytesTotal: number;
  speedBps: number;
  etaSeconds: number;
  message: string;
}

export interface ServerPlayerSample {
  name: string;
  id: string;
}

export interface ServerStatus {
  online: boolean;
  address: string;
  port: number;
  pingMs: number;
  playersOnline: number;
  playersMax: number;
  playerSample: ServerPlayerSample[];
  motd: string;
  versionName: string;
  error?: string;
}

export interface NetworkDiagnostics {
  host: string;
  port: number;
  tcpReachable: boolean;
  avgLatencyMs: number;
  minLatencyMs: number;
  maxLatencyMs: number;
  packetLossPercent: number;
  samplesMs: (number | null)[];
  diagnosis: string;
}

export interface ConflictIssue {
  severity: 'error' | 'warning';
  kind: string;
  modId: string;
  message: string;
  files: string[];
}

export interface CrashReportInfo {
  filename: string;
  path: string;
  modifiedAt: string;
  summary: string;
  likelyCauses: string[];
  rawExcerpt: string;
}

export interface MinecraftAccount {
  uuid: string;
  username: string;
  skinHeadUrl: string;
  expiresAt: number;
  isOfflineDev: boolean;
}

export interface DeviceCodePrompt {
  userCode: string;
  deviceCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
  message: string;
}

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseName: string;
  releaseNotes: string;
  downloadUrl?: string;
  assetName?: string;
  assetSize: number;
  htmlUrl: string;
}

export interface AdminSession {
  authenticated: boolean;
  githubUsername: string;
  avatarUrl: string;
  role: AdminRole;
}

export interface LocalAssetFile {
  name: string;
  path: string;
  size: number;
  kind: 'shader' | 'resourcepack' | 'screenshot' | 'world' | 'mod';
  modifiedAt: string;
  enabled: boolean;
}

export interface LaunchOutcome {
  launched: boolean;
  pid?: number;
  commandPreview: string;
  message: string;
  javaPath?: string;
}

export interface CustomLocalGame {
  id: string;
  name: string;
  exePath: string;
  args: string;
  coverUrl: string;
  accentColor: string;
  addedAt: string;
  lastPlayed?: string;
  playtimeMinutes: number;
}

export interface PlaytimeRecord {
  totalMinutes: number;
  sessions: number;
  lastPlayed: string;
}

export interface LaunchProfile {
  id: string;
  name: string;
  extraArgs: string;
  launchMode: LaunchMode;
  ramOverrideMb?: number;
}

export interface InstalledPackState {
  packId: string;
  version: string;
  installedAt: string;
  githubTag: string;
  fileCount: number;
}

export interface AppUpdateStatus {
  packId: string;
  installed: boolean;
  installedVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  source: 'manifest' | 'github' | 'up-to-date';
  releaseNotes: string;
}

export interface GitHubReleaseItem {
  tagName: string;
  name: string;
  body: string;
  publishedAt: string;
  htmlUrl: string;
  prerelease: boolean;
}

export interface GitHubIssueItem {
  number: number;
  title: string;
  state: string;
  labels: string[];
  author: string;
  createdAt: string;
  htmlUrl: string;
  comments: number;
}

export interface GitHubRepoDetails {
  slug: string;
  name: string;
  description: string;
  htmlUrl: string;
  iconUrl: string;
  heroImageUrl: string;
  latestVersion: string;
  latestTag: string;
  changelog: string;
  suggestedKind: PackKind;
  files: ManifestFile[];
  detectedExecutable: string;
  releases: GitHubReleaseItem[];
  issues: GitHubIssueItem[];
}

export interface GitHubRepoActivity {
  repoSlug: string;
  releases: GitHubReleaseItem[];
  issues: GitHubIssueItem[];
  openBugsCount: number;
}

export interface LoaderVersionsResult {
  loader: string;
  mcVersion: string;
  versions: string[];
}

export interface SocialAccount {
  provider: 'discord' | 'google';
  id: string;
  displayName: string;
  email: string;
  avatarUrl: string;
}
