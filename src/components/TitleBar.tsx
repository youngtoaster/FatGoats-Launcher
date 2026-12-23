import React from 'react';
import {
  ArrowDownCircle,
  Eye,
  MessageSquarePlus,
  Minus,
  Square,
  User,
  X,
} from 'lucide-react';
import { useLauncherStore } from '../store/useLauncherStore';
import { windowControls } from '../lib/tauri';

export const TitleBar: React.FC = () => {
  const {
    account,
    socialAccount,
    setAuthModalOpen,
    setFeedbackModalOpen,
    updateInfo,
    setUpdaterModalOpen,
    previewMode,
    setPreviewMode,
    setView,
    manifestSource,
  } = useLauncherStore();

  return (
    <header
      data-tauri-drag-region
      className="app-drag glass-strong relative z-30 flex h-12 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4"
    >
      {/* Left Brand */}
      <div className="flex items-center gap-2.5">
        <img src="/fatgoats-icon.png" alt="FatGoats" className="h-6 w-6 rounded-md object-contain" />
        <span className="font-display text-sm font-semibold tracking-tight text-white">
          FatGoats Launcher
        </span>
        <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
          v1.3.0
        </span>
        {manifestSource === 'fallback' && (
          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
            Offline cache
          </span>
        )}
      </div>

      {/* Center Preview Banner */}
      {previewMode && (
        <div className="app-no-drag flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-200">
          <Eye className="h-3.5 w-3.5" />
          <span>Dry-Run Preview Active</span>
          <button
            onClick={() => {
              setPreviewMode(false);
              setView('admin');
            }}
            className="ml-1 rounded bg-amber-400/20 px-2 py-0.5 text-[11px] hover:bg-amber-400/30"
          >
            Exit
          </button>
        </div>
      )}

      {/* Right Controls */}
      <div className="app-no-drag flex items-center gap-2">
        {updateInfo?.updateAvailable && (
          <button
            onClick={() => setUpdaterModalOpen(true)}
            className="flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/25"
          >
            <ArrowDownCircle className="h-3.5 w-3.5" />
            <span>Update v{updateInfo.latestVersion}</span>
          </button>
        )}

        <button
          onClick={() => setFeedbackModalOpen(true)}
          title="Send feedback or bug report"
          className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs text-[var(--text-secondary)] transition hover:bg-white/5 hover:text-white"
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Feedback</span>
        </button>

        {/* Launcher Account Badge (Discord / Google) */}
        <button
          onClick={() => setAuthModalOpen(true)}
          className="flex h-8 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-white/[0.03] px-2.5 text-xs transition hover:border-[var(--border-strong)] hover:bg-white/[0.07]"
        >
          {socialAccount ? (
            <>
              {socialAccount.avatarUrl && (
                <img
                  src={socialAccount.avatarUrl}
                  alt={socialAccount.displayName}
                  className="h-5 w-5 rounded-full bg-black/40"
                />
              )}
              <span className="max-w-[110px] truncate font-medium text-white">
                {socialAccount.displayName}
              </span>
            </>
          ) : account ? (
            <>
              <img
                src={account.skinHeadUrl}
                alt={account.username}
                className="h-5 w-5 rounded bg-black/40"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
              <span className="max-w-[110px] truncate font-medium text-white">
                {account.username}
              </span>
            </>
          ) : (
            <>
              <User className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              <span className="text-[var(--text-secondary)]">Sign in</span>
            </>
          )}
        </button>

        {/* Window Buttons */}
        <div className="ml-1 flex items-center gap-0.5">
          <button
            onClick={() => void windowControls.minimize()}
            aria-label="Minimize"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition hover:bg-white/10 hover:text-white"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => void windowControls.toggleMaximize()}
            aria-label="Maximize"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition hover:bg-white/10 hover:text-white"
          >
            <Square className="h-3 w-3" />
          </button>
          <button
            onClick={() => void windowControls.close()}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition hover:bg-red-500/80 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
