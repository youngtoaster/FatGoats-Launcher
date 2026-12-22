import React, { useEffect, useState } from 'react';
import { Archive, Camera, FolderOpen, Globe, RefreshCw } from 'lucide-react';
import type { LocalAssetFile, PackEntry } from '../types/manifest';
import { launcherApi } from '../lib/tauri';
import { useLauncherStore } from '../store/useLauncherStore';
import { formatBytes, formatRelativeDate } from '../lib/format';

export const ScreenshotsWorldsTab: React.FC<{ pack: PackEntry }> = ({ pack }) => {
  const { pushToast } = useLauncherStore();
  const [shots, setShots] = useState<LocalAssetFile[]>([]);
  const [worlds, setWorlds] = useState<LocalAssetFile[]>([]);
  const [busyWorld, setBusyWorld] = useState<string | null>(null);

  const load = async () => {
    const [s, w] = await Promise.all([
      launcherApi.listLocalAssets(pack.id, 'screenshot'),
      launcherApi.listLocalAssets(pack.id, 'world'),
    ]);
    setShots(s);
    setWorlds(w);
  };

  useEffect(() => {
    void load();
  }, [pack.id]);

  const backup = async (worldName: string) => {
    setBusyWorld(worldName);
    try {
      const zipPath = await launcherApi.backupWorld(pack.id, worldName);
      pushToast('World backup created', 'success', zipPath);
    } catch (e) {
      pushToast('Backup failed', 'error', String(e));
    } finally {
      setBusyWorld(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Singleplayer World Backups */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-[var(--brand-primary)]" />
            <h3 className="font-display text-sm font-semibold text-white">
              Singleplayer Worlds & Backups
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void load()}
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-white/10 hover:text-white"
              title="Refresh"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => void launcherApi.openInstanceFolder(pack.id, 'saves')}
              className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-white"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>Open saves</span>
            </button>
            <button
              onClick={() => void launcherApi.openInstanceFolder(pack.id, 'backups')}
              className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-white"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Open backups</span>
            </button>
          </div>
        </div>

        {worlds.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            No local singleplayer worlds found yet. Worlds appear here after your first play session.
          </p>
        ) : (
          <div className="space-y-2">
            {worlds.map((w) => (
              <div
                key={w.path}
                className="flex items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3"
              >
                <div>
                  <div className="text-sm font-medium text-white">{w.name}</div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {formatBytes(w.size)} · Last updated {formatRelativeDate(w.modifiedAt)}
                  </div>
                </div>
                <button
                  onClick={() => void backup(w.name)}
                  disabled={busyWorld === w.name}
                  className="flex items-center gap-1.5 rounded-lg bg-[var(--brand-primary)]/15 px-3 py-1.5 text-xs font-medium text-[var(--brand-primary)] transition hover:bg-[var(--brand-primary)]/25 disabled:opacity-50"
                >
                  <Archive className="h-3.5 w-3.5" />
                  <span>{busyWorld === w.name ? 'Zipping...' : 'Backup world'}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Screenshots Gallery */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-[var(--brand-secondary)]" />
            <h3 className="font-display text-sm font-semibold text-white">
              Screenshots ({shots.length})
            </h3>
          </div>
          <button
            onClick={() => void launcherApi.openInstanceFolder(pack.id, 'screenshots')}
            className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-white"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Open folder</span>
          </button>
        </div>

        {shots.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Press F2 in Minecraft to capture screenshots — they will show up automatically here.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {shots.map((s) => (
              <div
                key={s.path}
                className="rounded-xl border border-[var(--border-subtle)] bg-black/30 p-3 text-xs"
              >
                <div className="truncate font-medium text-white">{s.name}</div>
                <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  {formatBytes(s.size)} · {formatRelativeDate(s.modifiedAt)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
