import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { openUrl } from '@tauri-apps/plugin-opener';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type {
  AdminSession,
  ConflictIssue,
  CrashReportInfo,
  DeviceCodePrompt,
  DownloadProgress,
  LaunchOutcome,
  LauncherManifest,
  LauncherSettings,
  LocalAssetFile,
  MinecraftAccount,
  NetworkDiagnostics,
  PackEntry,
  PreFlightReport,
  ServerStatus,
  SystemSpecs,
  UpdateInfo,
} from '../types/manifest';
import { FALLBACK_MANIFEST } from '../data/fallbackManifest';

export const isTauriRuntime = (): boolean =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export async function openExternalUrl(url: string) {
  if (isTauriRuntime()) {
    try {
      await openUrl(url);
      return;
    } catch {
      // fall through
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function pickLocalFile(filters?: { name: string; extensions: string[] }[]): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const result = await openDialog({ multiple: false, filters });
  return typeof result === 'string' ? result : null;
}

export const windowControls = {
  minimize: () => (isTauriRuntime() ? getCurrentWindow().minimize() : Promise.resolve()),
  toggleMaximize: () => (isTauriRuntime() ? getCurrentWindow().toggleMaximize() : Promise.resolve()),
  close: () => (isTauriRuntime() ? getCurrentWindow().close() : Promise.resolve()),
  hideToTray: () => (isTauriRuntime() ? invoke('cmd_hide_to_tray') : Promise.resolve()),
};

export const launcherApi = {
  async fetchManifest(channel: 'stable' | 'beta'): Promise<LauncherManifest> {
    if (isTauriRuntime()) {
      return invoke<LauncherManifest>('cmd_fetch_manifest', { channel });
    }
    const url =
      channel === 'beta'
        ? 'https://raw.githubusercontent.com/youngtoaster/FatGoats-Launcher/main/manifest-beta.json'
        : 'https://raw.githubusercontent.com/youngtoaster/FatGoats-Launcher/main/manifest.json';
    try {
      const resp = await fetch(`${url}?t=${Date.now()}`);
      if (resp.ok) return (await resp.json()) as LauncherManifest;
    } catch {
      // fallback
    }
    return FALLBACK_MANIFEST;
  },

  async loadSettings(): Promise<LauncherSettings> {
    if (isTauriRuntime()) return invoke<LauncherSettings>('cmd_load_settings');
    try {
      const raw = localStorage.getItem('fg_settings');
      if (raw) return JSON.parse(raw) as LauncherSettings;
    } catch {
      // default
    }
    return {
      allocatedRamMb: 6144,
      autoOptimizeJvm: true,
      jvmPreset: 'aikar',
      customJvmArgs: '',
      bandwidthLimitKbps: 0,
      trayOnLaunch: 'minimize',
      restoreOnExit: true,
      soundEnabled: true,
      cloudKeybindSync: true,
      discordRpcEnabled: true,
      autoCheckUpdates: true,
      globalChannel: 'stable',
      packChannels: {},
      optionalModsEnabled: {},
      microsoftClientId: '',
    };
  },

  async saveSettings(settings: LauncherSettings): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('cmd_save_settings', { settings });
      return;
    }
    localStorage.setItem('fg_settings', JSON.stringify(settings));
  },

  async detectSystemSpecs(): Promise<SystemSpecs> {
    if (isTauriRuntime()) return invoke<SystemSpecs>('cmd_detect_system_specs');
    return {
      totalRamMb: 16384,
      availableRamMb: 9800,
      recommendedRamMb: 6144,
      freeDiskMb: 202800,
      cpuBrand: 'Desktop preview environment',
      cpuCores: navigator.hardwareConcurrency || 8,
      osName: 'Windows 11',
    };
  },

  async preflightCheck(pack: PackEntry): Promise<PreFlightReport> {
    if (isTauriRuntime()) return invoke<PreFlightReport>('cmd_preflight_check', { pack });
    const system = await this.detectSystemSpecs();
    return {
      ok: true,
      warnings: [],
      system,
      requiredDiskMb: pack.recommendedSpecs.diskSpaceMb,
      recommendedRamMb: pack.recommendedSpecs.recommendedRamMb,
      minRamMb: pack.recommendedSpecs.minRamMb,
    };
  },

  syncPack: (
    pack: PackEntry,
    enabledOptional: string[],
    safeMode: boolean,
    forceVerifyAll: boolean
  ) =>
    isTauriRuntime()
      ? invoke<string>('cmd_sync_pack', { pack, enabledOptional, safeMode, forceVerifyAll })
      : Promise.resolve('Desktop IPC required to sync files locally.'),

  pauseDownload: (paused: boolean) =>
    isTauriRuntime() ? invoke('cmd_pause_download', { paused }) : Promise.resolve(),

  cancelDownload: () => (isTauriRuntime() ? invoke('cmd_cancel_download') : Promise.resolve()),

  launchPack: (
    pack: PackEntry,
    settings: LauncherSettings,
    account: MinecraftAccount | null,
    launchModeOverride: string | null,
    safeMode: boolean,
    extraArgs: string | null
  ): Promise<LaunchOutcome> =>
    isTauriRuntime()
      ? invoke<LaunchOutcome>('cmd_launch_pack', {
          pack,
          settings,
          account,
          launchModeOverride,
          safeMode,
          extraArgs,
        })
      : Promise.resolve({
          launched: false,
          commandPreview: `javaw.exe -Xmx${settings.allocatedRamMb}M --pack ${pack.id}${safeMode ? ' [SAFE MODE]' : ''}`,
          message: 'Run the Windows desktop installer (.exe) to provision Java and launch games.',
        }),

  async pingServer(address: string, port: number): Promise<ServerStatus> {
    if (isTauriRuntime()) return invoke<ServerStatus>('cmd_ping_server', { address, port });
    return {
      online: false,
      address,
      port,
      pingMs: 0,
      playersOnline: 0,
      playersMax: 0,
      playerSample: [],
      motd: '',
      versionName: '',
      error: 'Live TCP server ping runs inside the Windows desktop client.',
    };
  },

  async runDiagnostics(host: string, port: number): Promise<NetworkDiagnostics> {
    if (isTauriRuntime()) return invoke<NetworkDiagnostics>('cmd_run_diagnostics', { host, port });
    return {
      host,
      port,
      tcpReachable: false,
      avgLatencyMs: 0,
      minLatencyMs: 0,
      maxLatencyMs: 0,
      packetLossPercent: 100,
      samplesMs: [null, null, null, null, null],
      diagnosis: 'TCP probe diagnostics require the Windows desktop client.',
    };
  },

  scanConflicts: (pack: PackEntry): Promise<ConflictIssue[]> =>
    isTauriRuntime() ? invoke<ConflictIssue[]>('cmd_scan_conflicts', { pack }) : Promise.resolve([]),

  listCrashReports: (packId: string): Promise<CrashReportInfo[]> =>
    isTauriRuntime() ? invoke<CrashReportInfo[]>('cmd_list_crash_reports', { packId }) : Promise.resolve([]),

  listLocalAssets: (packId: string, kind: string): Promise<LocalAssetFile[]> =>
    isTauriRuntime() ? invoke<LocalAssetFile[]>('cmd_list_local_assets', { packId, kind }) : Promise.resolve([]),

  toggleLocalAsset: (filePath: string, enable: boolean): Promise<string> =>
    invoke<string>('cmd_toggle_local_asset', { filePath, enable }),

  backupWorld: (packId: string, worldName: string): Promise<string> =>
    invoke<string>('cmd_backup_world', { packId, worldName }),

  openInstanceFolder: (packId: string, subdir?: string) =>
    isTauriRuntime() ? invoke('cmd_open_instance_folder', { packId, subdir: subdir || null }) : Promise.resolve(),

  createShortcut: (packId: string, packName: string): Promise<string> =>
    invoke<string>('cmd_create_shortcut', { packId, packName }),

  syncCloudOptions: (packId: string, push: boolean) =>
    isTauriRuntime() ? invoke('cmd_sync_cloud_options', { packId, push }) : Promise.resolve(),

  msStartDeviceCode: (clientId: string): Promise<DeviceCodePrompt> =>
    invoke<DeviceCodePrompt>('cmd_ms_start_device_code', { clientId }),

  msPollDeviceCode: (clientId: string, deviceCode: string): Promise<MinecraftAccount | null> =>
    invoke<MinecraftAccount | null>('cmd_ms_poll_device_code', { clientId, deviceCode }),

  async createOfflineAccount(username: string): Promise<MinecraftAccount> {
    if (isTauriRuntime()) return invoke<MinecraftAccount>('cmd_create_offline_account', { username });
    const clean = username.trim() || 'FatGoatsPlayer';
    return {
      uuid: '00000000000040008000000000000001',
      username: clean,
      skinHeadUrl: `https://mc-heads.net/head/${encodeURIComponent(clean)}/64`,
      expiresAt: Date.now() / 1000 + 86400 * 30,
      isOfflineDev: true,
    };
  },

  signOutMinecraft: () => (isTauriRuntime() ? invoke('cmd_sign_out_minecraft') : Promise.resolve()),

  setDiscordPresence: (details: string, status: string) =>
    isTauriRuntime() ? invoke<boolean>('cmd_discord_set_presence', { details, status }) : Promise.resolve(false),

  async checkUpdate(): Promise<UpdateInfo> {
    if (isTauriRuntime()) return invoke<UpdateInfo>('cmd_check_update');
    return {
      currentVersion: '1.0.0',
      latestVersion: '1.0.0',
      updateAvailable: false,
      releaseName: 'v1.0.0',
      releaseNotes: '',
      assetSize: 0,
      htmlUrl: 'https://github.com/youngtoaster/FatGoats-Launcher/releases/latest',
    };
  },

  installUpdate: (downloadUrl: string, assetName: string) =>
    invoke<string>('cmd_install_update', { downloadUrl, assetName }),

  adminLogin: (token: string, manifest: LauncherManifest): Promise<AdminSession> =>
    invoke<AdminSession>('cmd_admin_login', { token, manifest }),

  adminCheckSavedSession: (manifest: LauncherManifest): Promise<AdminSession | null> =>
    isTauriRuntime() ? invoke<AdminSession | null>('cmd_admin_check_saved_session', { manifest }) : Promise.resolve(null),

  adminLogout: () => (isTauriRuntime() ? invoke('cmd_admin_logout') : Promise.resolve()),

  adminPublishManifest: (manifest: LauncherManifest, channel: string, commitMessage: string): Promise<string> =>
    invoke<string>('cmd_admin_publish_manifest', { manifest, channel, commitMessage }),

  adminUploadAsset: (localPath: string, repoRelPath: string, commitMessage: string): Promise<string> =>
    invoke<string>('cmd_admin_upload_asset', { localPath, repoRelPath, commitMessage }),

  adminFetchSnapshot: (snapshotPath: string): Promise<LauncherManifest> =>
    invoke<LauncherManifest>('cmd_admin_fetch_snapshot', { snapshotPath }),

  hashLocalFile: (path: string): Promise<[string, number]> =>
    invoke<[string, number]>('cmd_hash_local_file', { path }),

  submitFeedback: (
    webhookUrl: string,
    title: string,
    category: string,
    message: string,
    crashExcerpt?: string
  ): Promise<string> =>
    isTauriRuntime()
      ? invoke<string>('cmd_submit_feedback', {
          webhookUrl,
          title,
          category,
          message,
          crashExcerpt: crashExcerpt || null,
        })
      : Promise.resolve(
          `OPEN_URL:https://github.com/youngtoaster/FatGoats-Launcher/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(message)}`
        ),

  launchExternalExe: (path: string, args: string[]) =>
    invoke<number>('cmd_launch_external_exe', { path, args }),

  onDownloadProgress: (cb: (p: DownloadProgress) => void) =>
    isTauriRuntime()
      ? listen<DownloadProgress>('download-progress', (ev) => cb(ev.payload))
      : Promise.resolve(() => {}),

  onProtocolLaunch: (cb: (packId: string) => void) =>
    isTauriRuntime()
      ? listen<string>('protocol-launch', (ev) => cb(ev.payload))
      : Promise.resolve(() => {}),

  onUpdaterProgress: (cb: (p: { downloaded: number; total: number; percent: number }) => void) =>
    isTauriRuntime()
      ? listen<{ downloaded: number; total: number; percent: number }>('updater-progress', (ev) =>
          cb(ev.payload)
        )
      : Promise.resolve(() => {}),
};
