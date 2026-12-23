import React from 'react';
import {
  Calendar,
  Gamepad2,
  Home,
  MessageCircle,
  Plus,
  Settings,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { useLauncherStore } from '../store/useLauncherStore';
import { openExternalUrl } from '../lib/tauri';
import { playUiSound } from '../lib/sound';
import { DISCORD_URL } from '../data/fallbackManifest';

export const Sidebar: React.FC = () => {
  const {
    view,
    selectedPackId,
    selectedCustomGameId,
    setView,
    selectCustomGame,
    getActiveManifest,
    customGames,
    setImportModalOpen,
    settings,
    isAdminUnlocked,
    appUpdates,
  } = useLauncherStore();

  const manifest = getActiveManifest();
  const visiblePacks = [...manifest.packs]
    .filter((p) => !p.hidden)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const hover = () => playUiSound('hover', settings.soundEnabled);

  return (
    <aside className="glass-strong z-20 flex w-[76px] shrink-0 flex-col items-center justify-between border-r border-[var(--border-subtle)] py-3">
      <div className="flex w-full flex-col items-center gap-2 overflow-y-auto scrollbar-thin px-2">
        {/* Primary Nav */}
        <RailButton
          active={view === 'home'}
          label="Home"
          onMouseEnter={hover}
          onClick={() => setView('home')}
        >
          <Home className="h-5 w-5" />
        </RailButton>

        <RailButton
          active={view === 'events'}
          label="Events"
          onMouseEnter={hover}
          onClick={() => setView('events')}
        >
          <Calendar className="h-5 w-5" />
        </RailButton>

        <div className="my-1.5 h-px w-8 bg-white/10" />

        {/* Hosted Packs & Games */}
        {visiblePacks.map((pack) => {
          const isActive = view === 'pack' && selectedPackId === pack.id;
          return (
            <button
              key={pack.id}
              onMouseEnter={hover}
              onClick={() => setView('pack', pack.id)}
              title={`${pack.name} (v${pack.version})`}
              className={`group relative flex h-12 w-12 items-center justify-center rounded-2xl border transition ${
                isActive
                  ? 'border-white/25 bg-white/10 shadow-lg'
                  : 'border-transparent bg-white/[0.03] hover:border-white/15 hover:bg-white/[0.08]'
              }`}
              style={isActive ? { boxShadow: `0 0 20px -4px ${pack.accentColor}` } : undefined}
            >
              {isActive && (
                <span
                  className="absolute -left-2 h-6 w-1 rounded-r-full"
                  style={{ backgroundColor: pack.accentColor }}
                />
              )}
              <img
                src={pack.iconUrl || '/fatgoats-icon.png'}
                alt={pack.name}
                className="h-8 w-8 rounded-lg object-contain"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = '/fatgoats-icon.png';
                }}
              />
              {pack.maintenance.enabled && (
                <span
                  className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-black"
                  title="Maintenance Mode"
                >
                  <Wrench className="h-2.5 w-2.5" />
                </span>
              )}
              {!pack.maintenance.enabled && appUpdates[pack.id]?.updateAvailable && (
                <span
                  className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-[#0A0B0F] bg-emerald-400"
                  title={`Update v${appUpdates[pack.id].latestVersion} available`}
                />
              )}
            </button>
          );
        })}

        {/* User-imported Local Games */}
        {customGames.map((g) => {
          const isActive = view === 'custom-game' && selectedCustomGameId === g.id;
          return (
            <button
              key={g.id}
              onMouseEnter={hover}
              onClick={() => selectCustomGame(g.id)}
              title={`${g.name} (Local)`}
              className={`relative flex h-12 w-12 items-center justify-center rounded-2xl border transition ${
                isActive
                  ? 'border-white/25 bg-white/10'
                  : 'border-transparent bg-white/[0.03] hover:border-white/15 hover:bg-white/[0.08]'
              }`}
            >
              {g.coverUrl ? (
                <img src={g.coverUrl} alt={g.name} className="h-8 w-8 rounded-lg object-cover" />
              ) : (
                <Gamepad2 className="h-5 w-5 text-[var(--text-secondary)]" />
              )}
            </button>
          );
        })}

        {/* Add local .exe */}
        <button
          onMouseEnter={hover}
          onClick={() => setImportModalOpen(true)}
          title="Import local .exe game"
          className="flex h-11 w-11 items-center justify-center rounded-2xl border border-dashed border-white/15 text-[var(--text-secondary)] transition hover:border-white/35 hover:bg-white/5 hover:text-white"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {/* Bottom Utilities */}
      <div className="flex flex-col items-center gap-2 pt-2">
        <div className="mb-1 h-px w-8 bg-white/10" />
        <button
          onMouseEnter={hover}
          onClick={() => void openExternalUrl(manifest.launcher.discordUrl || DISCORD_URL)}
          title="Join FatGoats Discord"
          className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#5865F2]/20 text-[#9AA4FF] transition hover:bg-[#5865F2]/35 hover:text-white"
        >
          <MessageCircle className="h-5 w-5" />
        </button>

        {isAdminUnlocked && (
          <RailButton
            active={view === 'admin'}
            label="Admin Studio"
            onMouseEnter={hover}
            onClick={() => setView('admin')}
          >
            <ShieldCheck className="h-5 w-5" />
          </RailButton>
        )}

        <RailButton
          active={view === 'settings'}
          label="Settings"
          onMouseEnter={hover}
          onClick={() => setView('settings')}
        >
          <Settings className="h-5 w-5" />
        </RailButton>
      </div>
    </aside>
  );
};

const RailButton: React.FC<{
  active: boolean;
  label: string;
  onClick: () => void;
  onMouseEnter: () => void;
  children: React.ReactNode;
}> = ({ active, label, onClick, onMouseEnter, children }) => (
  <button
    onClick={onClick}
    onMouseEnter={onMouseEnter}
    title={label}
    className={`relative flex h-11 w-11 items-center justify-center rounded-2xl transition ${
      active
        ? 'bg-[var(--brand-primary)]/20 text-[var(--brand-primary)]'
        : 'text-[var(--text-secondary)] hover:bg-white/[0.06] hover:text-white'
    }`}
  >
    {active && (
      <span className="absolute -left-2 h-5 w-1 rounded-r-full bg-[var(--brand-primary)]" />
    )}
    {children}
  </button>
);
