import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  Layers,
  Package,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { ConflictIssue, LocalAssetFile, PackEntry } from '../types/manifest';
import { useLauncherStore } from '../store/useLauncherStore';
import { launcherApi } from '../lib/tauri';
import { formatBytes } from '../lib/format';

interface Props {
  pack: PackEntry;
}

export const ModsAndAssetsTab: React.FC<Props> = ({ pack }) => {
  const { settings, toggleOptionalMod, pushToast } = useLauncherStore();
  const [conflicts, setConflicts] = useState<ConflictIssue[]>([]);
  const [scanning, setScanning] = useState(false);
  const [shaders, setShaders] = useState<LocalAssetFile[]>([]);
  const [packs, setPacks] = useState<LocalAssetFile[]>([]);

  const enabledOptional = settings.optionalModsEnabled[pack.id] ?? [];

  const scan = async () => {
    setScanning(true);
    try {
      const [c, sh, rp] = await Promise.all([
        launcherApi.scanConflicts(pack),
        launcherApi.listLocalAssets(pack.id, 'shader'),
        launcherApi.listLocalAssets(pack.id, 'resourcepack'),
      ]);
      setConflicts(c);
      setShaders(sh);
      setPacks(rp);
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    void scan();
  }, [pack.id]);

  const toggleAsset = async (item: LocalAssetFile) => {
    try {
      await launcherApi.toggleLocalAsset(item.path, !item.enabled);
      await scan();
      pushToast(item.enabled ? 'Disabled asset' : 'Enabled asset', 'success', item.name);
    } catch (e) {
      pushToast('Toggle failed', 'error', String(e));
    }
  };

  const requiredFiles = pack.files.filter((f) => !f.optional);
  const optionalFiles = pack.files.filter((f) => f.optional);

  return (
    <div className="space-y-6">
      {/* Conflict Detector Card */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {conflicts.length === 0 ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-amber-400" />
            )}
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                Pre-Launch Mod Conflict Scanner
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                {conflicts.length === 0
                  ? 'No duplicate mods, missing libraries, or loader mismatches detected.'
                  : `${conflicts.length} issue(s) found inside this instance's mods folder.`}
              </p>
            </div>
          </div>
          <button
            onClick={() => void scan()}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white/5 px-3 py-1.5 text-xs text-white hover:bg-white/10"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
            <span>Re-scan</span>
          </button>
        </div>

        {conflicts.length > 0 && (
          <div className="mt-4 space-y-2">
            {conflicts.map((issue, idx) => (
              <div
                key={idx}
                className={`rounded-xl border p-3 text-xs ${
                  issue.severity === 'error'
                    ? 'border-red-500/35 bg-red-500/10 text-red-200'
                    : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                }`}
              >
                <div className="font-semibold">{issue.modId} · {issue.kind}</div>
                <div className="mt-0.5 opacity-90">{issue.message}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Optional Mods & Shaders from Manifest */}
      {optionalFiles.length > 0 && (
        <div className="glass-panel rounded-2xl p-5">
          <div className="mb-3 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--pack-accent)]" />
            <h3 className="font-display text-sm font-semibold text-white">Optional Add-ons</h3>
          </div>
          <div className="space-y-2.5">
            {optionalFiles.map((file) => {
              const checked = enabledOptional.includes(file.path);
              return (
                <label
                  key={file.path}
                  className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-white/[0.02] p-3.5 transition hover:bg-white/[0.05]"
                >
                  <div>
                    <div className="text-sm font-medium text-white">{file.path.split('/').pop()}</div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {file.description || `${file.kind} · ${formatBytes(file.size)}`}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => void toggleOptionalMod(pack.id, file.path)}
                    className="h-4 w-4 accent-[var(--brand-primary)]"
                  />
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Core Managed Files */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-[var(--brand-primary)]" />
            <h3 className="font-display text-sm font-semibold text-white">
              Managed Pack Files ({requiredFiles.length})
            </h3>
          </div>
          <button
            onClick={() => void launcherApi.openInstanceFolder(pack.id, 'mods')}
            className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-white"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Open mods folder</span>
          </button>
        </div>

        {requiredFiles.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            No mod files published in this manifest yet. Upload JARs inside Admin Studio.
          </p>
        ) : (
          <div className="divide-y divide-white/5">
            {requiredFiles.map((file) => (
              <div key={file.path} className="flex items-center justify-between gap-4 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-medium text-white">{file.path}</div>
                  {file.description && (
                    <div className="truncate text-[var(--text-muted)]">{file.description}</div>
                  )}
                </div>
                <div className="shrink-0 text-right font-mono text-[11px] text-[var(--text-secondary)]">
                  <div>{formatBytes(file.size)}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    sha256:{file.sha256.slice(0, 10)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Shaders & Resource Packs Local Hub */}
      {pack.kind === 'minecraft' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <LocalAssetCard
            title="Shader Packs"
            items={shaders}
            onOpenFolder={() => void launcherApi.openInstanceFolder(pack.id, 'shaderpacks')}
            onToggle={toggleAsset}
          />
          <LocalAssetCard
            title="Resource Packs"
            items={packs}
            onOpenFolder={() => void launcherApi.openInstanceFolder(pack.id, 'resourcepacks')}
            onToggle={toggleAsset}
          />
        </div>
      )}
    </div>
  );
};

const LocalAssetCard: React.FC<{
  title: string;
  items: LocalAssetFile[];
  onOpenFolder: () => void;
  onToggle: (item: LocalAssetFile) => void;
}> = ({ title, items, onOpenFolder, onToggle }) => (
  <div className="glass-panel rounded-2xl p-5">
    <div className="mb-3 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <Layers className="h-4 w-4 text-[var(--brand-secondary)]" />
        <h3 className="font-display text-sm font-semibold text-white">{title}</h3>
      </div>
      <button
        onClick={onOpenFolder}
        className="flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-white"
      >
        <FolderOpen className="h-3.5 w-3.5" />
        <span>Drop files</span>
      </button>
    </div>
    {items.length === 0 ? (
      <p className="text-xs text-[var(--text-muted)]">
        None installed yet. Open the folder to drop in `.zip` packs, then re-scan.
      </p>
    ) : (
      <div className="space-y-2">
        {items.map((item) => (
          <div
            key={item.path}
            className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2 text-xs"
          >
            <span className={`truncate ${item.enabled ? 'text-white' : 'text-[var(--text-muted)] line-through'}`}>
              {item.name.replace(/\.disabled$/, '')}
            </span>
            <button
              onClick={() => onToggle(item)}
              className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                item.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-[var(--text-secondary)]'
              }`}
            >
              {item.enabled ? 'On' : 'Off'}
            </button>
          </div>
        ))}
      </div>
    )}
  </div>
);
