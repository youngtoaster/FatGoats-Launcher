import React from 'react';
import {
  ArrowDownCircle,
  Cloud,
  Gauge,
  MessageCircle,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import { useLauncherStore } from '../store/useLauncherStore';
import { launcherApi, openExternalUrl } from '../lib/tauri';
import { DISCORD_URL } from '../data/fallbackManifest';

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    systemSpecs,
    loadManifest,
    setUpdateInfo,
    setUpdaterModalOpen,
    pushToast,
  } = useLauncherStore();

  const checkUpdates = async () => {
    try {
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

  return (
    <div className="h-full overflow-y-auto scrollbar-thin p-6 lg:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Settings</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Customize downloads, system tray behavior, Java performance, and updates.
          </p>
        </div>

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

        {/* Account / Microsoft OAuth */}
        <section className="glass-panel space-y-3 rounded-2xl p-6">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-[var(--brand-primary)]" />
            <h2 className="font-display text-sm font-semibold text-white">
              Microsoft OAuth Configuration
            </h2>
          </div>
          <label className="block text-xs">
            <span className="text-[var(--text-secondary)]">
              Azure App Client ID (public PKCE / Device Code ID — never enter a client secret)
            </span>
            <input
              value={settings.microsoftClientId}
              onChange={(e) => void updateSettings({ microsoftClientId: e.target.value })}
              placeholder="00000000-0000-0000-0000-000000000000"
              className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 font-mono text-xs text-white"
            />
          </label>
        </section>

        {/* Detected PC & Updates */}
        <section className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6">
          <div className="text-xs text-[var(--text-secondary)]">
            <div className="font-display text-sm font-semibold text-white">
              FatGoats Launcher v1.0.0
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
              <span>Refresh manifest</span>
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
