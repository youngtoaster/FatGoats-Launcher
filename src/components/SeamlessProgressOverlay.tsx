import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLauncherStore } from '../store/useLauncherStore';

/**
 * Clean, distraction-free in-app progress overlay shown whenever the launcher is
 * silently installing/updating itself or a modpack/game/app — hides all installer
 * wizards, console output, and technical file paths behind a single smooth bar.
 */
export const SeamlessProgressOverlay: React.FC = () => {
  const { download, selfUpdateProgress } = useLauncherStore();

  const isPackBusy =
    download !== null &&
    (download.status === 'checking' ||
      download.status === 'downloading' ||
      download.status === 'verifying' ||
      download.status === 'cleaning');

  const visible = selfUpdateProgress !== null || isPackBusy;

  let title = 'Installing...';
  let subtitle = 'Please wait while setup finishes.';
  let percent = 0;

  if (selfUpdateProgress !== null) {
    title = 'Updating FatGoats Launcher';
    subtitle = selfUpdateProgress.stage || 'Installing and restarting...';
    percent = Math.max(2, Math.min(100, Math.round(selfUpdateProgress.percent)));
  } else if (download && isPackBusy) {
    title =
      download.status === 'checking'
        ? 'Checking files'
        : download.status === 'cleaning'
          ? 'Preparing update'
          : download.status === 'verifying'
            ? 'Installing...'
            : 'Downloading...';
    subtitle =
      download.status === 'verifying'
        ? 'Finishing setup inside the app.'
        : 'Everything installs automatically in the background.';
    percent =
      download.bytesTotal > 0
        ? Math.max(2, Math.min(99, Math.round((download.bytesDownloaded / download.bytesTotal) * 100)))
        : download.filesTotal > 0
          ? Math.max(2, Math.min(99, Math.round((download.filesCompleted / download.filesTotal) * 100)))
          : 10;
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0B0F]/82 p-6 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            className="glass-strong w-full max-w-sm rounded-3xl border border-white/12 p-7 text-center shadow-2xl"
          >
            <img
              src="/fatgoats-icon.png"
              alt="FatGoats"
              className="mx-auto h-14 w-14 rounded-2xl object-contain"
            />
            <h2 className="font-display mt-4 text-lg font-semibold text-white">{title}</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{subtitle}</p>

            <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#F0A52B] to-[#2B7CE9] transition-all duration-200 ease-out"
                style={{ width: `${percent}%` }}
              />
            </div>

            <div className="mt-2 font-mono text-xs font-medium text-[var(--text-secondary)]">
              {percent}%
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
