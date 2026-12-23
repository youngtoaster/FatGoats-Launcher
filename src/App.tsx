import { useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { useLauncherStore } from './store/useLauncherStore';
import { launcherApi } from './lib/tauri';
import { SplashScreen } from './components/SplashScreen';
import { SeasonalAmbient } from './components/SeasonalAmbient';
import { TitleBar } from './components/TitleBar';
import { Sidebar } from './components/Sidebar';
import { HomeView } from './components/HomeView';
import { PackDetailView } from './components/PackDetailView';
import { EventsCalendarView } from './components/EventsCalendarView';
import { AdminStudioView } from './components/AdminStudioView';
import { SettingsView } from './components/SettingsView';
import { CustomGameView } from './components/CustomGameView';
import { DownloadBar } from './components/DownloadBar';
import { Modals } from './components/Modals';
import { SeamlessProgressOverlay } from './components/SeamlessProgressOverlay';

export default function App() {
  const {
    splashVisible,
    setSplashVisible,
    view,
    selectedPackId,
    selectedCustomGameId,
    setView,
    getActiveManifest,
    getActiveTheme,
    loadManifest,
    updateSettings,
    loadSystemSpecs,
    setDownload,
    setUpdateInfo,
    setSelfUpdateProgress,
    toasts,
    dismissToast,
    customGames,
    pushToast,
    refreshInstalledAndUpdates,
    isAdminUnlocked,
  } = useLauncherStore();

  const theme = getActiveTheme();
  const manifest = getActiveManifest();
  const selectedPack = manifest.packs.find((p) => p.id === selectedPackId) || manifest.packs[0];
  const selectedCustomGame = customGames.find((g) => g.id === selectedCustomGameId);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    let unlistenDl: (() => void) | undefined;
    let unlistenUpd: (() => void) | undefined;
    let unlistenProto: (() => void) | undefined;

    const boot = async () => {
      unlistenDl = await launcherApi.onDownloadProgress((p) => {
        setDownload(p);
        if (p.status === 'complete') {
          window.setTimeout(() => {
            useLauncherStore.getState().setDownload(null);
          }, 900);
        }
      });
      unlistenUpd = await launcherApi.onUpdaterProgress((p) => {
        setSelfUpdateProgress({
          percent: p.percent,
          stage: p.stage || 'Installing update...',
        });
      });

      const s = await launcherApi.loadSettings();
      await updateSettings(s);
      await Promise.all([loadManifest(s.globalChannel), loadSystemSpecs()]);
      await refreshInstalledAndUpdates();

      if (s.autoCheckUpdates) {
        try {
          const upd = await launcherApi.checkUpdate();
          setUpdateInfo(upd);
          // Silently download, install (/S), and auto-relaunch behind the progress bar
          if (upd.updateAvailable && upd.downloadUrl && upd.assetName) {
            setSelfUpdateProgress({ percent: 2, stage: 'Downloading update...' });
            await launcherApi.installUpdate(upd.downloadUrl, upd.assetName);
          }
        } catch {
          setSelfUpdateProgress(null);
        }
      }

      unlistenProto = await launcherApi.onProtocolLaunch((packId) => {
        setView('pack', packId);
        pushToast('Opened from fatgoats:// link', 'info', `Selected ${packId}`);
      });
    };

    void boot();
    return () => {
      unlistenDl?.();
      unlistenUpd?.();
      unlistenProto?.();
    };
  }, []);

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-base)] text-[var(--text-primary)]">
      <SeasonalAmbient theme={theme} />

      <AnimatePresence>
        {splashVisible && <SplashScreen onDone={() => setSplashVisible(false)} />}
      </AnimatePresence>

      <TitleBar />

      <div className="relative z-10 flex min-h-0 flex-1">
        <Sidebar />

        <main className="min-w-0 flex-1 overflow-hidden">
          {view === 'home' && <HomeView />}
          {view === 'pack' && selectedPack && <PackDetailView pack={selectedPack} />}
          {view === 'events' && <EventsCalendarView />}
          {view === 'admin' && (isAdminUnlocked ? <AdminStudioView /> : <SettingsView />)}
          {view === 'settings' && <SettingsView />}
          {view === 'custom-game' && selectedCustomGame && (
            <CustomGameView game={selectedCustomGame} />
          )}
        </main>
      </div>

      <DownloadBar />
      <Modals />
      <SeamlessProgressOverlay />

      {/* Toast Stack */}
      <div className="pointer-events-none fixed bottom-16 right-4 z-50 flex w-80 flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`glass-strong pointer-events-auto flex items-start justify-between gap-3 rounded-xl border p-3.5 text-xs shadow-2xl ${
              t.tone === 'error'
                ? 'border-red-500/40 text-red-100'
                : t.tone === 'warning'
                  ? 'border-amber-500/40 text-amber-100'
                  : t.tone === 'success'
                    ? 'border-emerald-500/40 text-emerald-100'
                    : 'border-white/15 text-white'
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="font-semibold break-words">{t.title}</div>
              {t.description && (
                <div className="mt-0.5 text-[11px] opacity-80 break-all">{t.description}</div>
              )}
            </div>
            <button onClick={() => dismissToast(t.id)} className="shrink-0 opacity-70 hover:opacity-100">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
