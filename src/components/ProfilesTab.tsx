import React, { useState } from 'react';
import { Cloud, Cpu, ExternalLink, Plus, Trash2 } from 'lucide-react';
import type { LaunchMode, PackEntry } from '../types/manifest';
import { useLauncherStore } from '../store/useLauncherStore';
import { launcherApi } from '../lib/tauri';

export const ProfilesTab: React.FC<{ pack: PackEntry }> = ({ pack }) => {
  const {
    settings,
    updateSettings,
    systemSpecs,
    profiles,
    saveProfile,
    deleteProfile,
    pushToast,
  } = useLauncherStore();

  const [newName, setNewName] = useState('');
  const [newArgs, setNewArgs] = useState('');
  const [newMode, setNewMode] = useState<LaunchMode>(pack.defaultLaunchMode);

  const packProfiles = profiles[pack.id] ?? [];
  const maxSliderRam = systemSpecs ? Math.max(4096, Math.min(24576, systemSpecs.totalRamMb - 2048)) : 16384;

  const createShortcut = async () => {
    try {
      const path = await launcherApi.createShortcut(pack.id, pack.name);
      pushToast('Desktop shortcut created', 'success', path);
    } catch (e) {
      pushToast('Could not create shortcut', 'error', String(e));
    }
  };

  const addProfile = () => {
    if (!newName.trim()) return;
    saveProfile(pack.id, {
      id: `${Date.now()}`,
      name: newName.trim(),
      extraArgs: newArgs.trim(),
      launchMode: newMode,
    });
    setNewName('');
    setNewArgs('');
    pushToast('Launch profile saved', 'success', newName.trim());
  };

  return (
    <div className="space-y-6">
      {/* Memory & JVM Optimizer */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[var(--brand-primary)]" />
            <h3 className="font-display text-sm font-semibold text-white">
              Memory Allocation & JVM Optimizer
            </h3>
          </div>
          {systemSpecs && (
            <button
              onClick={() => {
                void updateSettings({ allocatedRamMb: systemSpecs.recommendedRamMb });
                pushToast(
                  'Recommended RAM applied',
                  'success',
                  `${(systemSpecs.recommendedRamMb / 1024).toFixed(1)} GB based on your PC`
                );
              }}
              className="rounded-lg bg-[var(--brand-primary)]/15 px-3 py-1 text-xs font-medium text-[var(--brand-primary)] hover:bg-[var(--brand-primary)]/25"
            >
              Auto-recommend ({(systemSpecs.recommendedRamMb / 1024).toFixed(0)} GB)
            </button>
          )}
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--text-secondary)]">Allocated RAM</span>
            <span className="font-mono font-semibold text-white">
              {(settings.allocatedRamMb / 1024).toFixed(1)} GB ({settings.allocatedRamMb} MB)
            </span>
          </div>
          <input
            type="range"
            min={2048}
            max={maxSliderRam}
            step={512}
            value={Math.min(settings.allocatedRamMb, maxSliderRam)}
            onChange={(e) => void updateSettings({ allocatedRamMb: Number(e.target.value) })}
            className="mt-2 w-full accent-[var(--brand-primary)]"
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {(['aikar', 'zgc', 'custom'] as const).map((preset) => (
            <button
              key={preset}
              onClick={() => void updateSettings({ jvmPreset: preset })}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                settings.jvmPreset === preset
                  ? 'border-[var(--brand-primary)]/50 bg-[var(--brand-primary)]/15 text-[var(--brand-primary)]'
                  : 'border-[var(--border-subtle)] bg-white/[0.03] text-[var(--text-secondary)] hover:text-white'
              }`}
            >
              {preset === 'aikar' ? "Aikar's G1GC" : preset === 'zgc' ? 'Generational ZGC' : 'Custom Flags'}
            </button>
          ))}
        </div>

        {settings.jvmPreset === 'custom' && (
          <input
            type="text"
            value={settings.customJvmArgs}
            onChange={(e) => void updateSettings({ customJvmArgs: e.target.value })}
            placeholder="-XX:+UseG1GC -Dsun.java2d.opengl=true"
            className="mt-3 w-full rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 font-mono text-xs text-white focus:border-[var(--brand-primary)] focus:outline-none"
          />
        )}
      </div>

      {/* Cloud Keybinds Sync & Desktop Shortcut */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-[var(--brand-secondary)]" />
            <h3 className="font-display text-sm font-semibold text-white">Keybinds & Video Sync</h3>
          </div>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
            Back up or apply your `options.txt` controls and video settings across modpacks.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => {
                void launcherApi.syncCloudOptions(pack.id, true);
                pushToast('Keybinds backed up', 'success', 'Saved from this pack to shared profile.');
              }}
              className="rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/15"
            >
              Backup current
            </button>
            <button
              onClick={() => {
                void launcherApi.syncCloudOptions(pack.id, false);
                pushToast('Keybinds applied', 'success', 'Copied saved options.txt into this pack.');
              }}
              className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-white hover:bg-white/10"
            >
              Restore saved
            </button>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center gap-2">
            <ExternalLink className="h-4 w-4 text-[var(--brand-primary)]" />
            <h3 className="font-display text-sm font-semibold text-white">Direct Desktop Shortcut</h3>
          </div>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
            Creates a Windows shortcut using `fatgoats://launch/{pack.id}` that auto-checks updates on double-click.
          </p>
          <button
            onClick={() => void createShortcut()}
            className="mt-4 rounded-lg bg-[var(--brand-primary)]/15 px-3.5 py-1.5 text-xs font-medium text-[var(--brand-primary)] hover:bg-[var(--brand-primary)]/25"
          >
            Create desktop shortcut
          </button>
        </div>
      </div>

      {/* Custom Launch Profiles */}
      <div className="glass-panel rounded-2xl p-5">
        <h3 className="font-display text-sm font-semibold text-white">Custom Launch Profiles</h3>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Profile name (e.g. Low Spec)"
            className="rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 text-xs text-white focus:border-[var(--brand-primary)] focus:outline-none"
          />
          <input
            value={newArgs}
            onChange={(e) => setNewArgs(e.target.value)}
            placeholder="Extra launch args"
            className="rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 font-mono text-xs text-white focus:border-[var(--brand-primary)] focus:outline-none"
          />
          <div className="flex gap-2">
            <select
              value={newMode}
              onChange={(e) => setNewMode(e.target.value as LaunchMode)}
              className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[#141720] px-2.5 py-2 text-xs text-white"
            >
              <option value="auto-join">Auto-Join</option>
              <option value="main-menu">Main Menu</option>
            </select>
            <button
              onClick={addProfile}
              className="flex items-center gap-1 rounded-xl bg-[var(--brand-primary)] px-3 py-2 text-xs font-semibold text-[#0A0B0F]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Save</span>
            </button>
          </div>
        </div>

        {packProfiles.length > 0 && (
          <div className="mt-4 space-y-2">
            {packProfiles.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <div className="font-medium text-white">{p.name}</div>
                  <div className="font-mono text-[11px] text-[var(--text-muted)]">
                    {p.launchMode} · {p.extraArgs || 'default flags'}
                  </div>
                </div>
                <button
                  onClick={() => deleteProfile(pack.id, p.id)}
                  className="text-[var(--text-muted)] hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
