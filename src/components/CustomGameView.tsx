import React from 'react';
import { Gamepad2, Play, Trash2 } from 'lucide-react';
import type { CustomLocalGame } from '../types/manifest';
import { launcherApi } from '../lib/tauri';
import { useLauncherStore } from '../store/useLauncherStore';

export const CustomGameView: React.FC<{ game: CustomLocalGame }> = ({ game }) => {
  const { removeCustomGame, recordLaunch, pushToast } = useLauncherStore();

  const launch = async () => {
    try {
      await launcherApi.launchExternalExe(
        game.exePath,
        game.args ? game.args.split(/\s+/) : []
      );
      recordLaunch(game.id);
      pushToast(`Launched ${game.name}`, 'success');
    } catch (e) {
      pushToast('Launch failed', 'error', String(e));
    }
  };

  return (
    <div className="h-full overflow-y-auto p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="glass-panel flex flex-wrap items-center justify-between gap-6 rounded-3xl p-8">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--brand-secondary)]/20 text-[var(--brand-secondary)]">
              <Gamepad2 className="h-8 w-8" />
            </div>
            <div>
              <span className="text-xs text-[var(--text-muted)]">Local Library Shortcut</span>
              <h1 className="font-display text-3xl font-bold text-white">{game.name}</h1>
              <p className="mt-1 font-mono text-xs text-[var(--text-secondary)]">{game.exePath}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => void launch()}
              className="flex items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 py-2.5 text-sm font-bold text-[#0A0B0F]"
            >
              <Play className="h-4 w-4 fill-current" /> Play
            </button>
            <button
              onClick={() => removeCustomGame(game.id)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-500/30 text-red-300 hover:bg-red-500/15"
              title="Remove shortcut"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
