import { create } from 'zustand';
import type {
  AdminSession,
  AppUpdateStatus,
  CustomLocalGame,
  DownloadProgress,
  InstalledPackState,
  LaunchProfile,
  LauncherManifest,
  LauncherSettings,
  MinecraftAccount,
  PlaytimeRecord,
  ReleaseChannel,
  SeasonalTheme,
  SocialAccount,
  SystemSpecs,
  UpdateInfo,
} from '../types/manifest';
import { FALLBACK_MANIFEST } from '../data/fallbackManifest';
import { launcherApi } from '../lib/tauri';
import { playUiSound } from '../lib/sound';

export type NavView = 'home' | 'pack' | 'events' | 'admin' | 'settings' | 'custom-game';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

interface LauncherStore {
  splashVisible: boolean;
  setSplashVisible: (v: boolean) => void;

  view: NavView;
  selectedPackId: string;
  selectedCustomGameId: string | null;
  setView: (v: NavView, packId?: string) => void;
  selectCustomGame: (id: string) => void;

  manifest: LauncherManifest;
  manifestLoading: boolean;
  manifestSource: 'remote' | 'fallback';
  loadManifest: (channel?: ReleaseChannel) => Promise<void>;

  // Admin dry-run / preview mode
  previewMode: boolean;
  draftManifest: LauncherManifest | null;
  setPreviewMode: (enabled: boolean, draft?: LauncherManifest | null) => void;
  setDraftManifest: (draft: LauncherManifest | null) => void;

  settings: LauncherSettings;
  updateSettings: (patch: Partial<LauncherSettings>) => Promise<void>;
  toggleOptionalMod: (packId: string, filePath: string) => Promise<void>;

  systemSpecs: SystemSpecs | null;
  loadSystemSpecs: () => Promise<void>;

  account: MinecraftAccount | null;
  setAccount: (acc: MinecraftAccount | null) => void;

  socialAccount: SocialAccount | null;
  setSocialAccount: (acc: SocialAccount | null) => void;

  // Local username/password admin UI gate (unlocked from bottom of Settings)
  isAdminUnlocked: boolean;
  setAdminUnlocked: (v: boolean) => void;

  adminSession: AdminSession | null;
  setAdminSession: (s: AdminSession | null) => void;

  // Per-pack installed states & startup update check statuses
  installedStates: Record<string, InstalledPackState>;
  appUpdates: Record<string, AppUpdateStatus>;
  refreshInstalledAndUpdates: () => Promise<void>;
  markPackInstalled: (packId: string, version: string) => void;

  download: DownloadProgress | null;
  setDownload: (d: DownloadProgress | null) => void;

  updateInfo: UpdateInfo | null;
  setUpdateInfo: (u: UpdateInfo | null) => void;
  updaterModalOpen: boolean;
  setUpdaterModalOpen: (v: boolean) => void;
  selfUpdateProgress: { percent: number; stage: string } | null;
  setSelfUpdateProgress: (p: { percent: number; stage: string } | null) => void;

  authModalOpen: boolean;
  setAuthModalOpen: (v: boolean) => void;
  importModalOpen: boolean;
  setImportModalOpen: (v: boolean) => void;
  feedbackModalOpen: boolean;
  setFeedbackModalOpen: (v: boolean, crashExcerpt?: string) => void;
  feedbackCrashExcerpt: string;

  customGames: CustomLocalGame[];
  addCustomGame: (g: CustomLocalGame) => void;
  removeCustomGame: (id: string) => void;

  playtime: Record<string, PlaytimeRecord>;
  recordLaunch: (id: string) => void;

  profiles: Record<string, LaunchProfile[]>;
  saveProfile: (packId: string, profile: LaunchProfile) => void;
  deleteProfile: (packId: string, profileId: string) => void;

  reminders: string[];
  toggleReminder: (eventId: string) => void;

  toasts: ToastMessage[];
  pushToast: (title: string, tone?: ToastMessage['tone'], description?: string) => void;
  dismissToast: (id: string) => void;

  getActiveManifest: () => LauncherManifest;
  getActiveTheme: () => SeasonalTheme;
}

const loadJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

export const useLauncherStore = create<LauncherStore>((set, get) => ({
  splashVisible: true,
  setSplashVisible: (v) => set({ splashVisible: v }),

  view: 'home',
  selectedPackId: 'fatgoats-tcg',
  selectedCustomGameId: null,
  setView: (v, packId) => {
    playUiSound('click', get().settings.soundEnabled);
    set((s) => ({
      view: v,
      selectedPackId: packId ?? s.selectedPackId,
    }));
  },
  selectCustomGame: (id) => {
    playUiSound('click', get().settings.soundEnabled);
    set({ view: 'custom-game', selectedCustomGameId: id });
  },

  manifest: FALLBACK_MANIFEST,
  manifestLoading: false,
  manifestSource: 'fallback',
  loadManifest: async (channel) => {
    const targetChannel = channel ?? get().settings.globalChannel;
    set({ manifestLoading: true });
    try {
      const m = await launcherApi.fetchManifest(targetChannel);
      set({
        manifest: m,
        manifestSource: 'remote',
        manifestLoading: false,
      });
      if (m.broadcastAlert && !get().toasts.some((t) => t.id === m.broadcastAlert?.id)) {
        get().pushToast(
          m.broadcastAlert.title,
          m.broadcastAlert.severity === 'critical'
            ? 'error'
            : m.broadcastAlert.severity === 'warning'
              ? 'warning'
              : 'info',
          m.broadcastAlert.message
        );
      }
    } catch {
      set({ manifestLoading: false, manifestSource: 'fallback' });
    }
  },

  previewMode: false,
  draftManifest: null,
  setPreviewMode: (enabled, draft) =>
    set((s) => ({
      previewMode: enabled,
      draftManifest: draft !== undefined ? draft : s.draftManifest,
    })),
  setDraftManifest: (draft) => set({ draftManifest: draft }),

  settings: {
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
    discordClientId: '',
    googleClientId: '',
  },
  updateSettings: async (patch) => {
    const next = { ...get().settings, ...patch };
    set({ settings: next });
    await launcherApi.saveSettings(next);
  },
  toggleOptionalMod: async (packId, filePath) => {
    const current = get().settings.optionalModsEnabled[packId] ?? [];
    const exists = current.includes(filePath);
    const updatedList = exists
      ? current.filter((p) => p !== filePath)
      : [...current, filePath];
    await get().updateSettings({
      optionalModsEnabled: {
        ...get().settings.optionalModsEnabled,
        [packId]: updatedList,
      },
    });
  },

  systemSpecs: null,
  loadSystemSpecs: async () => {
    const specs = await launcherApi.detectSystemSpecs();
    set({ systemSpecs: specs });
  },

  account: loadJson<MinecraftAccount | null>('fg_account', null),
  setAccount: (acc) => {
    if (acc) localStorage.setItem('fg_account', JSON.stringify(acc));
    else localStorage.removeItem('fg_account');
    set({ account: acc });
  },

  socialAccount: loadJson<SocialAccount | null>('fg_social_account', null),
  setSocialAccount: (acc) => {
    if (acc) localStorage.setItem('fg_social_account', JSON.stringify(acc));
    else localStorage.removeItem('fg_social_account');
    set({ socialAccount: acc });
  },

  isAdminUnlocked: loadJson<boolean>('fg_admin_unlocked', false),
  setAdminUnlocked: (v) => {
    localStorage.setItem('fg_admin_unlocked', JSON.stringify(v));
    set({ isAdminUnlocked: v });
  },

  adminSession: null,
  setAdminSession: (s) => set({ adminSession: s }),

  installedStates: loadJson<Record<string, InstalledPackState>>('fg_installed', {}),
  appUpdates: {},
  refreshInstalledAndUpdates: async () => {
    const packs = get().getActiveManifest().packs;
    const ids = packs.map((p) => p.id);
    const localStates = await launcherApi.listInstalledStates(ids);
    const merged: Record<string, InstalledPackState> = { ...get().installedStates };
    for (const s of localStates) merged[s.packId] = s;
    set({ installedStates: merged });
    localStorage.setItem('fg_installed', JSON.stringify(merged));

    const updates = await launcherApi.checkAppUpdates(packs);
    const updMap: Record<string, AppUpdateStatus> = {};
    for (const u of updates) {
      const local = merged[u.packId];
      const installed = u.installed || Boolean(local);
      const installedVersion = u.installedVersion || local?.version || '';
      updMap[u.packId] = {
        ...u,
        installed,
        installedVersion,
        updateAvailable: installed && installedVersion !== u.latestVersion,
      };
    }
    set({ appUpdates: updMap });
  },
  markPackInstalled: (packId, version) => {
    const next = {
      ...get().installedStates,
      [packId]: {
        packId,
        version,
        installedAt: new Date().toISOString(),
        githubTag: `v${version}`,
        fileCount: 1,
      },
    };
    localStorage.setItem('fg_installed', JSON.stringify(next));
    set((s) => ({
      installedStates: next,
      appUpdates: {
        ...s.appUpdates,
        [packId]: {
          packId,
          installed: true,
          installedVersion: version,
          latestVersion: version,
          updateAvailable: false,
          source: 'up-to-date',
          releaseNotes: s.appUpdates[packId]?.releaseNotes || '',
        },
      },
    }));
  },

  download: null,
  setDownload: (d) => set({ download: d }),

  updateInfo: null,
  setUpdateInfo: (u) => set({ updateInfo: u }),
  updaterModalOpen: false,
  setUpdaterModalOpen: (v) => set({ updaterModalOpen: v }),
  selfUpdateProgress: null,
  setSelfUpdateProgress: (p) => set({ selfUpdateProgress: p }),

  authModalOpen: false,
  setAuthModalOpen: (v) => set({ authModalOpen: v }),
  importModalOpen: false,
  setImportModalOpen: (v) => set({ importModalOpen: v }),
  feedbackModalOpen: false,
  feedbackCrashExcerpt: '',
  setFeedbackModalOpen: (v, crashExcerpt) =>
    set({ feedbackModalOpen: v, feedbackCrashExcerpt: crashExcerpt ?? '' }),

  customGames: loadJson<CustomLocalGame[]>('fg_custom_games', []),
  addCustomGame: (g) => {
    const next = [...get().customGames, g];
    localStorage.setItem('fg_custom_games', JSON.stringify(next));
    set({ customGames: next });
  },
  removeCustomGame: (id) => {
    const next = get().customGames.filter((g) => g.id !== id);
    localStorage.setItem('fg_custom_games', JSON.stringify(next));
    set({ customGames: next, view: 'home' });
  },

  playtime: loadJson<Record<string, PlaytimeRecord>>('fg_playtime', {}),
  recordLaunch: (id) => {
    const prev = get().playtime[id] ?? { totalMinutes: 0, sessions: 0, lastPlayed: '' };
    const next = {
      ...get().playtime,
      [id]: {
        totalMinutes: prev.totalMinutes + 1,
        sessions: prev.sessions + 1,
        lastPlayed: new Date().toISOString(),
      },
    };
    localStorage.setItem('fg_playtime', JSON.stringify(next));
    set({ playtime: next });
  },

  profiles: loadJson<Record<string, LaunchProfile[]>>('fg_profiles', {}),
  saveProfile: (packId, profile) => {
    const existing = get().profiles[packId] ?? [];
    const idx = existing.findIndex((p) => p.id === profile.id);
    const updated =
      idx >= 0 ? existing.map((p) => (p.id === profile.id ? profile : p)) : [...existing, profile];
    const next = { ...get().profiles, [packId]: updated };
    localStorage.setItem('fg_profiles', JSON.stringify(next));
    set({ profiles: next });
  },
  deleteProfile: (packId, profileId) => {
    const next = {
      ...get().profiles,
      [packId]: (get().profiles[packId] ?? []).filter((p) => p.id !== profileId),
    };
    localStorage.setItem('fg_profiles', JSON.stringify(next));
    set({ profiles: next });
  },

  reminders: loadJson<string[]>('fg_reminders', []),
  toggleReminder: (eventId) => {
    const cur = get().reminders;
    const next = cur.includes(eventId) ? cur.filter((x) => x !== eventId) : [...cur, eventId];
    localStorage.setItem('fg_reminders', JSON.stringify(next));
    set({ reminders: next });
  },

  toasts: [],
  pushToast: (title, tone = 'info', description) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (tone === 'error') playUiSound('error', get().settings.soundEnabled);
    if (tone === 'success') playUiSound('success', get().settings.soundEnabled);
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, title, tone, description }] }));
    window.setTimeout(() => {
      get().dismissToast(id);
    }, 5200);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  getActiveManifest: () => {
    const s = get();
    return s.previewMode && s.draftManifest ? s.draftManifest : s.manifest;
  },
  getActiveTheme: () => {
    const m = get().getActiveManifest();
    return (m.theme?.active || 'default') as SeasonalTheme;
  },
}));
