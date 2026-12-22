import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Cpu,
  FolderOpen,
  HardDrive,
  Play,
  ShieldAlert,
  Wrench,
  RefreshCw,
} from 'lucide-react';
import type { LaunchMode, PackEntry, PreFlightReport, ReleaseChannel } from '../types/manifest';
import { useLauncherStore } from '../store/useLauncherStore';
import { launcherApi } from '../lib/tauri';
import { playUiSound } from '../lib/sound';
import { formatPlaytime, formatRelativeDate } from '../lib/format';
import { ServerStatusWidget } from './ServerStatusWidget';
import { ModsAndAssetsTab } from './ModsAndAssetsTab';
import { ScreenshotsWorldsTab } from './ScreenshotsWorldsTab';
import { ProfilesTab } from './ProfilesTab';
import { CrashLogsTab } from './CrashLogsTab';

type PackTab = 'overview' | 'mods' | 'media' | 'profiles' | 'crashes';

export const PackDetailView: React.FC<{ pack: PackEntry }> = ({ pack }) => {
  const {
    getActiveManifest,
    settings,
    updateSettings,
    account,
    playtime,
    recordLaunch,
    pushToast,
    loadManifest,
  } = useLauncherStore();

  const manifest = getActiveManifest();
  const [tab, setTab] = useState<PackTab>('overview');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [launchMode, setLaunchMode] = useState<LaunchMode>(pack.defaultLaunchMode);
  const [busy, setBusy] = useState(false);
  const [preflight, setPreflight] = useState<PreFlightReport | null>(null);

  const channel: ReleaseChannel = settings.packChannels[pack.id] ?? settings.globalChannel;
  const stats = playtime[pack.id];
  const underMaintenance = manifest.maintenance.enabled || pack.maintenance.enabled;

  useEffect(() => {
    setLaunchMode(pack.defaultLaunchMode);
    void launcherApi.preflightCheck(pack).then(setPreflight);
    void launcherApi.setDiscordPresence(`Viewing ${pack.name}`, 'FatGoats Studios Launcher');
  }, [pack.id, pack.defaultLaunchMode]);

  const handleChannelChange = async (next: ReleaseChannel) => {
    await updateSettings({
      packChannels: { ...settings.packChannels, [pack.id]: next },
    });
    await loadManifest(next);
    pushToast(`Switched ${pack.name} to ${next === 'beta' ? 'Beta' : 'Stable'} channel`, 'info');
  };

  const handleSyncAndLaunch = async (safeMode = false, verifyOnly = false) => {
    setDropdownOpen(false);
    setBusy(true);
    try {
      const check = await launcherApi.preflightCheck(pack);
      setPreflight(check);
      if (!check.ok) {
        pushToast('Pre-flight system warning', 'warning', check.warnings[0]);
      }

      const enabledOptional = settings.optionalModsEnabled[pack.id] ?? [];
      await launcherApi.syncPack(pack, enabledOptional, safeMode, verifyOnly);

      if (verifyOnly) {
        pushToast('Files verified', 'success', `${pack.name} checksums are up to date.`);
        return;
      }

      playUiSound('launch', settings.soundEnabled);
      const outcome = await launcherApi.launchPack(
        pack,
        settings,
        account,
        launchMode,
        safeMode,
        null
      );
      recordLaunch(pack.id);
      pushToast(
        outcome.launched ? `Launched ${pack.name}` : 'Ready to launch',
        outcome.launched ? 'success' : 'info',
        outcome.message
      );
    } catch (err) {
      pushToast('Action failed', 'error', String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="flex h-full flex-col overflow-y-auto scrollbar-thin"
      style={
        {
          '--pack-accent': pack.accentColor,
          '--pack-secondary': pack.secondaryColor || '#2B7CE9',
        } as React.CSSProperties
      }
    >
      {/* Full-Bleed Animated Hero Banner */}
      <section className="relative min-h-[290px] shrink-0 overflow-hidden border-b border-[var(--border-subtle)] bg-[#0C0E14]">
        {pack.heroVideoUrl ? (
          <video
            src={pack.heroVideoUrl}
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 h-full w-full object-cover opacity-40"
          />
        ) : pack.heroImageUrl ? (
          <img
            src={pack.heroImageUrl}
            alt={pack.name}
            className="hero-ken-burns absolute inset-0 h-full w-full object-cover opacity-35"
          />
        ) : (
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(circle at 75% 25%, ${pack.accentColor}40, transparent 52%), radial-gradient(circle at 20% 80%, ${pack.secondaryColor || '#2B7CE9'}30, transparent 55%)`,
            }}
          />
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-base)] via-[var(--bg-base)]/65 to-transparent" />

        <div className="relative mx-auto flex max-w-6xl flex-col gap-5 p-7 lg:p-9">
          {/* Top Row: Badges & Live Server Status */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="rounded-full px-3 py-1 font-mono text-xs font-medium text-[#0A0B0F]"
                style={{ backgroundColor: pack.accentColor }}
              >
                v{pack.version}
              </span>
              {pack.kind === 'minecraft' && pack.minecraft && (
                <span className="rounded-full border border-white/15 bg-black/40 px-3 py-1 text-xs text-white backdrop-blur">
                  {pack.minecraft.loader} {pack.minecraft.mcVersion} · Java {pack.minecraft.javaMajor}
                </span>
              )}
              {pack.supportsBeta && (
                <select
                  value={channel}
                  onChange={(e) => void handleChannelChange(e.target.value as ReleaseChannel)}
                  className="rounded-full border border-white/15 bg-black/45 px-3 py-1 text-xs text-white backdrop-blur focus:outline-none"
                >
                  <option value="stable">Stable Channel</option>
                  <option value="beta">Beta / Testing</option>
                </select>
              )}
            </div>

            {pack.kind === 'minecraft' && pack.minecraft?.serverAddress && (
              <ServerStatusWidget
                address={pack.minecraft.serverAddress}
                port={pack.minecraft.serverPort}
              />
            )}
          </div>

          {/* Title & Description */}
          <div className="flex items-start gap-4">
            <img
              src={pack.iconUrl || '/fatgoats-icon.png'}
              alt={pack.name}
              className="h-16 w-16 shrink-0 rounded-2xl border border-white/15 bg-black/40 object-contain p-1.5 shadow-xl"
            />
            <div className="max-w-2xl">
              <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">{pack.name}</h1>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {pack.tagline}
              </p>
            </div>
          </div>

          {/* Maintenance Alert */}
          {underMaintenance && (
            <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs font-medium text-amber-200">
              <Wrench className="h-4 w-4 shrink-0" />
              <span>
                {pack.maintenance.message ||
                  manifest.maintenance.message ||
                  'Temporarily paused for server maintenance.'}
              </span>
            </div>
          )}

          {/* Action Bar: Play Split Button + Verify + Folder + Specs */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="relative flex">
              <button
                disabled={busy || underMaintenance}
                onClick={() => void handleSyncAndLaunch(false, false)}
                className="flex h-11 items-center gap-2 rounded-l-xl px-6 text-sm font-bold text-[#0A0B0F] shadow-lg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                style={{ backgroundColor: pack.accentColor }}
              >
                <Play className="h-4 w-4 fill-current" />
                <span>
                  {busy
                    ? 'Syncing...'
                    : launchMode === 'auto-join'
                      ? 'Play & Join Server'
                      : 'Play'}
                </span>
              </button>
              <button
                disabled={busy || underMaintenance}
                onClick={() => setDropdownOpen((o) => !o)}
                className="flex h-11 w-9 items-center justify-center rounded-r-xl border-l border-black/20 text-[#0A0B0F] transition hover:brightness-110 disabled:opacity-50"
                style={{ backgroundColor: pack.accentColor }}
                aria-label="Launch options"
              >
                <ChevronDown className="h-4 w-4" />
              </button>

              {dropdownOpen && (
                <div className="glass-strong absolute left-0 top-full z-40 mt-2 w-60 rounded-xl p-1.5 shadow-2xl">
                  <button
                    onClick={() => {
                      setLaunchMode('auto-join');
                      setDropdownOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-white hover:bg-white/10"
                  >
                    <span>Auto-Join Server</span>
                    {launchMode === 'auto-join' && <span className="text-[var(--pack-accent)]">Default</span>}
                  </button>
                  <button
                    onClick={() => {
                      setLaunchMode('main-menu');
                      setDropdownOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-white hover:bg-white/10"
                  >
                    <span>Launch to Main Menu</span>
                    {launchMode === 'main-menu' && <span className="text-[var(--pack-accent)]">Default</span>}
                  </button>
                  <div className="my-1 h-px bg-white/10" />
                  <button
                    onClick={() => void handleSyncAndLaunch(true, false)}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-amber-300 hover:bg-amber-500/15"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>Launch in Safe Mode</span>
                  </button>
                </div>
              )}
            </div>

            <button
              disabled={busy}
              onClick={() => void handleSyncAndLaunch(false, true)}
              className="glass-panel flex h-11 items-center gap-2 rounded-xl px-4 text-xs font-medium text-white transition hover:bg-white/10 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Verify / Repair</span>
            </button>

            <button
              onClick={() => void launcherApi.openInstanceFolder(pack.id)}
              className="glass-panel flex h-11 items-center gap-2 rounded-xl px-4 text-xs font-medium text-white transition hover:bg-white/10"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>Instance folder</span>
            </button>

            {preflight && (
              <div
                className={`ml-auto flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                  preflight.ok
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/35 bg-amber-500/12 text-amber-200'
                }`}
                title={preflight.warnings.join('\n') || 'System meets recommended specs'}
              >
                {preflight.ok ? (
                  <Cpu className="h-3.5 w-3.5" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" />
                )}
                <span>
                  {preflight.ok ? 'Specs Ready' : 'Low Spec Warning'}
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Tabs Navigation */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-base)]/80 px-7 lg:px-9">
        <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto">
          {(
            [
              ['overview', 'Overview'],
              ['mods', 'Mods & Shaders'],
              ['media', 'Worlds & Screenshots'],
              ['profiles', 'Profiles & RAM'],
              ['crashes', 'Crash Logs'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`relative px-4 py-3 text-xs font-medium transition whitespace-nowrap ${
                tab === id ? 'text-white' : 'text-[var(--text-secondary)] hover:text-white'
              }`}
            >
              {label}
              {tab === id && (
                <span
                  className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full"
                  style={{ backgroundColor: pack.accentColor }}
                />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Body */}
      <div className="mx-auto w-full max-w-6xl flex-1 p-7 lg:p-9">
        {tab === 'overview' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-5 lg:col-span-2">
              <div className="glass-panel rounded-2xl p-6">
                <h2 className="font-display text-base font-semibold text-white">About</h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {pack.description}
                </p>
              </div>
              <div className="glass-panel rounded-2xl p-6">
                <h2 className="font-display text-base font-semibold text-white">
                  Latest Patch Notes
                </h2>
                <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-relaxed text-[var(--text-secondary)]">
                  {pack.changelog || 'No changelog published yet.'}
                </pre>
              </div>
            </div>

            <div className="space-y-4">
              <div className="glass-panel rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-sm font-semibold text-white">Recommended Specs</h3>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <Cpu className="h-3.5 w-3.5" /> RAM
                  </span>
                  <span className="text-white">
                    {(pack.recommendedSpecs.recommendedRamMb / 1024).toFixed(0)} GB (min{' '}
                    {(pack.recommendedSpecs.minRamMb / 1024).toFixed(0)} GB)
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <HardDrive className="h-3.5 w-3.5" /> Disk Space
                  </span>
                  <span className="text-white">
                    {(pack.recommendedSpecs.diskSpaceMb / 1024).toFixed(1)} GB
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  CPU: {pack.recommendedSpecs.cpuHint}
                </div>
              </div>

              <div className="glass-panel rounded-2xl p-5 space-y-2 text-xs">
                <h3 className="font-display text-sm font-semibold text-white">Your Stats</h3>
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">Playtime</span>
                  <span className="text-white">
                    {stats ? formatPlaytime(stats.totalMinutes) : 'Not played yet'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">Launches</span>
                  <span className="text-white">{stats?.sessions ?? 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">Last Played</span>
                  <span className="text-white">
                    {stats?.lastPlayed ? formatRelativeDate(stats.lastPlayed) : 'Never'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'mods' && <ModsAndAssetsTab pack={pack} />}
        {tab === 'media' && <ScreenshotsWorldsTab pack={pack} />}
        {tab === 'profiles' && <ProfilesTab pack={pack} />}
        {tab === 'crashes' && <CrashLogsTab pack={pack} />}
      </div>
    </div>
  );
};
