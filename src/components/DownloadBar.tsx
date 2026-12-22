import React from 'react';
import { CheckCircle2, Pause, Play, X, AlertTriangle, Loader2 } from 'lucide-react';
import { useLauncherStore } from '../store/useLauncherStore';
import { launcherApi } from '../lib/tauri';
import { formatBytes, formatEta, formatSpeed } from '../lib/format';

export const DownloadBar: React.FC = () => {
  const { download, setDownload } = useLauncherStore();
  if (!download) return null;

  const pct =
    download.bytesTotal > 0
      ? Math.min(100, Math.round((download.bytesDownloaded / download.bytesTotal) * 100))
      : download.filesTotal > 0
        ? Math.round((download.filesCompleted / download.filesTotal) * 100)
        : 0;

  const isActive =
    download.status === 'downloading' ||
    download.status === 'checking' ||
    download.status === 'cleaning' ||
    download.status === 'verifying';
  const isPaused = download.status === 'paused';

  return (
    <div className="glass-strong z-20 border-t border-[var(--border-subtle)] px-5 py-2.5">
      <div className="flex items-center gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {download.status === 'complete' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : download.status === 'error' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
          ) : (
            <Loader2 className={`h-4 w-4 shrink-0 text-[var(--brand-primary)] ${isActive ? 'animate-spin' : ''}`} />
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-medium text-white">
                {download.currentFile || download.message}
              </span>
              <span className="shrink-0 font-mono text-[11px] text-[var(--text-secondary)]">
                {download.bytesTotal > 0
                  ? `${formatBytes(download.bytesDownloaded)} / ${formatBytes(download.bytesTotal)} · ${formatSpeed(download.speedBps)} · ETA ${formatEta(download.etaSeconds)}`
                  : `${pct}%`}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  download.status === 'error'
                    ? 'bg-red-500'
                    : download.status === 'complete'
                      ? 'bg-emerald-500'
                      : 'bg-[var(--brand-primary)]'
                }`}
                style={{ width: `${download.status === 'complete' ? 100 : pct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {(isActive || isPaused) && (
            <>
              <button
                onClick={() => void launcherApi.pauseDownload(!isPaused)}
                className="flex h-7 items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-white/5 px-2.5 text-xs text-white hover:bg-white/10"
              >
                {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                <span>{isPaused ? 'Resume' : 'Pause'}</span>
              </button>
              <button
                onClick={() => void launcherApi.cancelDownload()}
                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-red-500/20 hover:text-red-300"
                title="Cancel download"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          {(download.status === 'complete' || download.status === 'error' || download.status === 'cancelled') && (
            <button
              onClick={() => setDownload(null)}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-white/10 hover:text-white"
              title="Dismiss"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
