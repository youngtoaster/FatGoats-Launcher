import React, { useEffect, useState } from 'react';
import {
  ArrowDownCircle,
  Cloud,
  ExternalLink,
  Gauge,
  Lock,
  LogOut,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  User,
  Volume2,
} from 'lucide-react';
import { useLauncherStore } from '../store/useLauncherStore';
import { launcherApi, openExternalUrl } from '../lib/tauri';
import { DISCORD_URL } from '../data/fallbackManifest';
import type { DeviceCodePrompt } from '../types/manifest';

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    systemSpecs,
    loadManifest,
    setUpdateInfo,
    setUpdaterModalOpen,
    pushToast,
    account,
    setAccount,
    isAdminUnlocked,
    setAdminUnlocked,
    setView,
    refreshInstalledAndUpdates,
  } = useLauncherStore();

  // Minecraft / Microsoft Link state
  const [msPrompt, setMsPrompt] = useState<DeviceCodePrompt | null>(null);
  const [msBusy, setMsBusy] = useState(false);
  const [offlineMcName, setOfflineMcName] = useState('FatGoatsPlayer');

  // Bottom Admin Login Gate state
  const [adminUser, setAdminUser] = useState('');
  const [adminPass, setAdminPass] = useState('');
  const [adminErr, setAdminErr] = useState('');

  useEffect(() => {
    if (!msPrompt) return;
    const id = window.setInterval(async () => {
      try {
        const res = await launcherApi.msPollDeviceCode(
          settings.microsoftClientId,
          msPrompt.deviceCode
        );
        if (res) {
          setAccount(res);
          setMsPrompt(null);
          pushToast(`Linked Minecraft: ${res.username}`, 'success');
        }
      } catch (e) {
        setMsPrompt(null);
        pushToast('Microsoft link failed', 'error', String(e));
      }
    }, Math.max(3, msPrompt.interval) * 1000);
    return () => window.clearInterval(id);
  }, [msPrompt]);

  const startMsLink = async () => {
    setMsBusy(true);
    try {
      const p = await launcherApi.msStartDeviceCode(settings.microsoftClientId);
      setMsPrompt(p);
      await openExternalUrl(p.verificationUri);
    } catch (e) {
      pushToast('Configure Azure Client ID first', 'warning', String(e));
    } finally {
      setMsBusy(false);
    }
  };

  const linkOfflineMc = async () => {
    const acc = await launcherApi.createOfflineAccount(offlineMcName);
    setAccount(acc);
    pushToast(`Linked local MC profile: ${acc.username}`, 'info');
  };

  const checkUpdates = async () => {
    try {
      await Promise.all([loadManifest(), refreshInstalledAndUpdates()]);
      const info = await launcherApi.checkUpdate();
      setUpdateInfo(info);
      if (info.updateAvailable) {
        setUpdaterModalOpen(true);
      } else {
        pushToast('You are up to date', 'success', `FatGoats Launcher v${info.currentVersion}`);
      }
    } catch (e) {
      pushToast('Update check failed', 'error', String(e));
    }
  };

  const handleAdminUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminErr('');
    const ok = await launcherApi.verifyLocalAdmin(adminUser, adminPass);
    if (ok) {
      setAdminUnlocked(true);
      setAdminUser('');
      setAdminPass('');
      pushToast('Admin Studio unlocked', 'success', 'Quick access added to your Home page.');
    } else {
      setAdminErr('Invalid username or password.');
    }
  };

  return (
    <div className="h-full overflow-y-auto scrollbar-thin p-6 lg:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Settings</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Customize downloads, linked accounts, system tray behavior, and updates.
          </p>
        </div>

        {/* Linked Minecraft / Microsoft Account (Moved here from top bar) */}
        <section className="glass-panel space-y-4 rounded-2xl p-6">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-[var(--brand-primary)]" />
            <h2 className="font-display text-sm font-semibold text-white">
              Link Minecraft / Microsoft Account
            </h2>
          </div>

          {account ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white/[0.04] p-4">
              <div className="flex items-center gap-3">
                <img
                  src={account.skinHeadUrl}
                  alt={account.username}
                  className="h-11 w-11 rounded-lg bg-black/40"
                />
                <div>
                  <div className="text-sm font-semibold text-white">{account.username}</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    {account.isOfflineDev ? 'Local testing profile' : 'Microsoft account linked'}
                  </div>
                </div>
              </div>
              <button
                onClick={async () => {
                  await launcherApi.signOutMinecraft();
                  setAccount(null);
                  pushToast('Unlinked Minecraft account', 'info');
                }}
                className="flex items-center gap-1.5 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-1.5 text-xs text-red-200 hover:bg-red-500/20"
              >
                <LogOut className="h-3.5 w-3.5" /> Unlink
              </button>
            </div>
          ) : msPrompt ? (
            <div className="space-y-2 rounded-xl bg-black/35 p-4 text-center">
              <p className="text-xs text-[var(--text-secondary)]">
                Enter this code at <span className="text-white">{msPrompt.verificationUri}</span>
              </p>
              <div className="font-mono text-2xl font-bold tracking-widest text-[var(--brand-primary)]">
                {msPrompt.userCode}
              </div>
              <button
                onClick={() => void openExternalUrl(msPrompt.verificationUri)}
                className="inline-flex items-center gap-1 text-xs text-[var(--brand-secondary)] hover:underline"
              >
                Open Microsoft Link <ExternalLink className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  disabled={msBusy}
                  onClick={() => void startMsLink()}
                  className="flex items-center gap-2 rounded-xl bg-[var(--brand-secondary)] px-4 py-2 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
                >
                  <User className="h-3.5 w-3.5" />
                  <span>{msBusy ? 'Starting...' : 'Link Microsoft Account'}</span>
                </button>
                <div className="flex flex-1 gap-2">
                  <input
                    value={offlineMcName}
                    onChange={(e) => setOfflineMcName(e.target.value)}
                    placeholder="Offline MC username"
                    className="min-w-[160px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 text-xs text-white"
                  />
                  <button
                    onClick={() => void linkOfflineMc()}
                    className="rounded-xl bg-white/10 px-3 py-2 text-xs text-white hover:bg-white/15"
                  >
                    Use offline
                  </button>
                </div>
              </div>
            </div>
          )}

          <label className="block text-xs">
            <span className="text-[var(--text-secondary)]">
              Azure App Client ID (Device Code flow — never enter a secret)
            </span>
            <input
              value={settings.microsoftClientId}
              onChange={(e) => void updateSettings({ microsoftClientId: e.target.value })}
              placeholder="00000000-0000-0000-0000-000000000000"
              className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 font-mono text-xs text-white"
            />
          </label>
        </section>

        {/* Sign-In Providers (Discord / Google OAuth Client IDs) */}
        <section className="glass-panel space-y-3 rounded-2xl p-6">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-[var(--brand-secondary)]" />
            <h2 className="font-display text-sm font-semibold text-white">
              Discord & Google Sign-In Providers
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="text-[var(--text-secondary)]">Discord OAuth Client ID</span>
              <input
                value={settings.discordClientId}
                onChange={(e) => void updateSettings({ discordClientId: e.target.value })}
                placeholder="Discord Application ID"
                className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 font-mono text-xs text-white"
              />
            </label>
            <label className="block text-xs">
              <span className="text-[var(--text-secondary)]">Google OAuth Client ID</span>
              <input
                value={settings.googleClientId}
                onChange={(e) => void updateSettings({ googleClientId: e.target.value })}
                placeholder="xxxx.apps.googleusercontent.com"
                className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 font-mono text-xs text-white"
              />
            </label>
          </div>
        </section>

        {/* Downloads & Channel */}
        <section className="glass-panel space-y-4 rounded-2xl p-6">
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-[var(--brand-primary)]" />
            <h2 className="font-display text-sm font-semibold text-white">
              Downloads & Release Channel
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="text-[var(--text-secondary)]">Global Channel</span>
              <select
                value={settings.globalChannel}
                onChange={(e) => {
                  const ch = e.target.value as 'stable' | 'beta';
                  void updateSettings({ globalChannel: ch });
                  void loadManifest(ch);
                }}
                className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[#141720] px-3 py-2 text-xs text-white"
              >
                <option value="stable">Stable (manifest.json)</option>
                <option value="beta">Beta / Testing (manifest-beta.json)</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="text-[var(--text-secondary)]">
                Speed Limit (KB/s, 0 = unlimited)
              </span>
              <input
                type="number"
                min={0}
                step={512}
                value={settings.bandwidthLimitKbps}
                onChange={(e) =>
                  void updateSettings({ bandwidthLimitKbps: Math.max(0, Number(e.target.value)) })
                }
                className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 font-mono text-xs text-white"
              />
            </label>
          </div>
        </section>

        {/* System Tray & Experience */}
        <section className="glass-panel space-y-4 rounded-2xl p-6">
          <div className="flex items-center gap-2">
            <Volume2 className="h-4 w-4 text-[var(--brand-secondary)]" />
            <h2 className="font-display text-sm font-semibold text-white">
              System Tray, Audio & Discord
            </h2>
          </div>

          <label className="block text-xs">
            <span className="text-[var(--text-secondary)]">On Game Launch</span>
            <select
              value={settings.trayOnLaunch}
              onChange={(e) =>
                void updateSettings({
                  trayOnLaunch: e.target.value as 'minimize' | 'close' | 'keep',
                })
              }
              className="mt-1.5 w-full max-w-xs rounded-xl border border-[var(--border-subtle)] bg-[#141720] px-3 py-2 text-xs text-white"
            >
              <option value="minimize">Minimize to Windows tray (recommended)</option>
              <option value="close">Close launcher completely</option>
              <option value="keep">Keep launcher open</option>
            </select>
          </label>

          <ToggleRow
            label="Restore launcher when game exits"
            checked={settings.restoreOnExit}
            onChange={(v) => void updateSettings({ restoreOnExit: v })}
          />
          <ToggleRow
            label="UI hover & click sound effects"
            checked={settings.soundEnabled}
            onChange={(v) => void updateSettings({ soundEnabled: v })}
          />
          <ToggleRow
            label="Discord Rich Presence status"
            checked={settings.discordRpcEnabled}
            onChange={(v) => void updateSettings({ discordRpcEnabled: v })}
          />
          <ToggleRow
            label="Sync options.txt & keybinds across packs"
            checked={settings.cloudKeybindSync}
            onChange={(v) => void updateSettings({ cloudKeybindSync: v })}
          />
        </section>

        {/* Detected PC & Updates */}
        <section className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6">
          <div className="text-xs text-[var(--text-secondary)]">
            <div className="font-display text-sm font-semibold text-white">
              FatGoats Launcher v1.1.0
            </div>
            {systemSpecs && (
              <div className="mt-1">
                {systemSpecs.osName} · {(systemSpecs.totalRamMb / 1024).toFixed(1)} GB RAM ·{' '}
                {(systemSpecs.freeDiskMb / 1024).toFixed(1)} GB free disk
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => void checkUpdates()}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-[#0A0B0F]"
            >
              <ArrowDownCircle className="h-3.5 w-3.5" />
              <span>Check for updates</span>
            </button>
            <button
              onClick={() => void loadManifest()}
              className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white/5 px-3.5 py-2 text-xs text-white hover:bg-white/10"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh catalog</span>
            </button>
            <button
              onClick={() => void openExternalUrl(DISCORD_URL)}
              className="flex items-center gap-1.5 rounded-xl bg-[#5865F2]/20 px-3.5 py-2 text-xs text-[#B8C1FF] hover:bg-[#5865F2]/30"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Discord</span>
            </button>
          </div>
        </section>

        {/* Admin Access Gate (Very Bottom of Settings) */}
        <section className="glass-panel rounded-2xl border-white/10 p-6">
          <div className="flex items-center gap-2">
            {isAdminUnlocked ? (
              <ShieldCheck className="h-4 w-4 text-[var(--brand-primary)]" />
            ) : (
              <Lock className="h-4 w-4 text-[var(--text-muted)]" />
            )}
            <h2 className="font-display text-sm font-semibold text-white">
              Admin Login
            </h2>
          </div>

          {isAdminUnlocked ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[var(--text-secondary)]">
                Admin Studio is unlocked. Quick access is available on your Home page and sidebar.
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setView('admin')}
                  className="rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-bold text-[#0A0B0F]"
                >
                  Open Admin Studio
                </button>
                <button
                  onClick={() => {
                    setAdminUnlocked(false);
                    pushToast('Admin access locked', 'info');
                  }}
                  className="rounded-xl border border-white/15 px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-white"
                >
                  Lock
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleAdminUnlock(e)} className="mt-3 space-y-3">
              <p className="text-xs text-[var(--text-secondary)]">
                Sign in with your FatGoats admin credentials to unlock Admin Studio on this device.
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <input
                  value={adminUser}
                  onChange={(e) => setAdminUser(e.target.value)}
                  placeholder="Username"
                  autoComplete="off"
                  className="rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 text-xs text-white focus:border-[var(--brand-primary)] focus:outline-none"
                />
                <input
                  type="password"
                  value={adminPass}
                  onChange={(e) => setAdminPass(e.target.value)}
                  placeholder="Password"
                  className="rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 text-xs text-white focus:border-[var(--brand-primary)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-bold text-[#0A0B0F] transition hover:brightness-110"
                >
                  Login as Admin
                </button>
              </div>
              {adminErr && <p className="text-xs text-red-400">{adminErr}</p>}
            </form>
          )}
        </section>
      </div>
    </div>
  );
};

const ToggleRow: React.FC<{
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <label className="flex cursor-pointer items-center justify-between text-xs text-white">
    <span>{label}</span>
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="h-4 w-4 accent-[var(--brand-primary)]"
    />
  </label>
);
