import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  MessageCircle,
  Play,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { useLauncherStore } from '../store/useLauncherStore';
import { formatCountdown, formatPlaytime, formatRelativeDate } from '../lib/format';
import { openExternalUrl } from '../lib/tauri';
import { DISCORD_URL } from '../data/fallbackManifest';

export const HomeView: React.FC = () => {
  const {
    getActiveManifest,
    setView,
    playtime,
    isAdminUnlocked,
    installedStates,
    appUpdates,
  } = useLauncherStore();
  const manifest = getActiveManifest();
  const [slide, setSlide] = useState(0);
  const [, setTick] = useState(0);

  const news = manifest.news;
  const currentNews = news[slide % Math.max(news.length, 1)];
  const packs = [...manifest.packs]
    .filter((p) => !p.hidden)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const featuredPack = packs.find((p) => p.featured) || packs[0];

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (news.length <= 1) return;
    const id = window.setInterval(() => setSlide((s) => (s + 1) % news.length), 8000);
    return () => window.clearInterval(id);
  }, [news.length]);

  const totalMinutes = Object.values(playtime).reduce((acc, r) => acc + r.totalMinutes, 0);

  return (
    <div className="h-full overflow-y-auto scrollbar-thin p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Global Maintenance Banner */}
        {manifest.maintenance.enabled && (
          <div className="flex items-center gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/12 px-5 py-3 text-sm text-amber-200">
            <Wrench className="h-4 w-4 shrink-0" />
            <span>{manifest.maintenance.message || 'FatGoats servers are under scheduled maintenance.'}</span>
          </div>
        )}

        {/* Admin Quick Access Bar (only visible after logging in at bottom of Settings) */}
        {isAdminUnlocked && (
          <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[var(--brand-primary)]/35 bg-[var(--brand-primary)]/10 px-5 py-3">
            <div className="flex items-center gap-2.5 text-sm font-medium text-white">
              <ShieldCheck className="h-4 w-4 text-[var(--brand-primary)]" />
              <span>Admin access enabled</span>
            </div>
            <button
              onClick={() => setView('admin')}
              className="flex items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-1.5 text-xs font-bold text-[#0A0B0F] transition hover:brightness-110"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Open Admin Studio</span>
            </button>
          </div>
        )}

        {/* Seasonal Theme Notice */}
        {manifest.theme.seasonalBanner && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--brand-primary)]/12 px-4 py-2 text-xs font-medium text-white">
            {manifest.theme.seasonalBanner}
          </div>
        )}

        {/* Hero News & Patch Notes Carousel */}
        {currentNews && (
          <section className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[#0E1017]">
            <div className="relative h-[300px] sm:h-[330px]">
              {currentNews.imageUrl ? (
                <img
                  src={currentNews.imageUrl}
                  alt={currentNews.title}
                  className="hero-ken-burns h-full w-full object-cover opacity-35"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
              ) : (
                <div
                  className="h-full w-full"
                  style={{
                    background:
                      'radial-gradient(circle at 80% 30%, rgba(43,124,233,0.28), transparent 55%), radial-gradient(circle at 20% 75%, rgba(240,165,43,0.24), transparent 50%)',
                  }}
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0A0B0F] via-[#0A0B0F]/65 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0A0B0F]/90 via-[#0A0B0F]/50 to-transparent" />

              <div className="absolute inset-0 flex flex-col justify-between p-7 sm:p-9">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[var(--brand-primary)]/20 px-3 py-1 text-xs font-medium text-[var(--brand-primary)]">
                      {currentNews.category === 'patch-notes'
                        ? 'Patch Notes'
                        : currentNews.category === 'event'
                          ? 'Community Event'
                          : 'Announcement'}
                    </span>
                    {currentNews.countdownTo && (
                      <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 font-mono text-xs text-white">
                        <Clock className="h-3 w-3 text-[var(--brand-primary)]" />
                        {formatCountdown(currentNews.countdownTo)}
                      </span>
                    )}
                  </div>

                  {news.length > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setSlide((s) => (s - 1 + news.length) % news.length)}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white/80 backdrop-blur transition hover:bg-black/60 hover:text-white"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setSlide((s) => (s + 1) % news.length)}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white/80 backdrop-blur transition hover:bg-black/60 hover:text-white"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="max-w-2xl">
                  <h1 className="font-display text-3xl font-bold leading-tight text-white sm:text-4xl">
                    {currentNews.title}
                  </h1>
                  <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {currentNews.summary}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    {currentNews.packId && (
                      <button
                        onClick={() => setView('pack', currentNews.packId)}
                        className="flex items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 py-2.5 text-sm font-semibold text-[#0A0B0F] transition hover:brightness-110"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        <span>Open Pack</span>
                      </button>
                    )}
                    {currentNews.videoUrl && (
                      <button
                        onClick={() => void openExternalUrl(currentNews.videoUrl!)}
                        className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm text-white transition hover:bg-white/10"
                      >
                        <ExternalLink className="h-4 w-4" />
                        <span>Watch video</span>
                      </button>
                    )}
                    <button
                      onClick={() => void openExternalUrl(manifest.launcher.discordUrl || DISCORD_URL)}
                      className="flex items-center gap-2 rounded-xl border border-[#5865F2]/40 bg-[#5865F2]/15 px-4 py-2.5 text-sm font-medium text-[#B8C1FF] transition hover:bg-[#5865F2]/25 hover:text-white"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>Join Discord</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Carousel Dots */}
            {news.length > 1 && (
              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-black/25 px-7 py-2.5 text-xs text-[var(--text-secondary)]">
                <span>
                  Posted {formatRelativeDate(currentNews.date)} by {currentNews.author || 'FatGoats Team'}
                </span>
                <div className="flex items-center gap-1.5">
                  {news.map((n, i) => (
                    <button
                      key={n.id}
                      onClick={() => setSlide(i)}
                      className={`h-1.5 rounded-full transition-all ${
                        i === slide % news.length
                          ? 'w-6 bg-[var(--brand-primary)]'
                          : 'w-1.5 bg-white/25 hover:bg-white/50'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Quick Stats Strip */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard label="Library" value={`${packs.length} Titles`} detail="Isolated delta-synced installs" />
          <StatCard
            label="Playtime"
            value={totalMinutes > 0 ? formatPlaytime(totalMinutes) : 'Ready to play'}
            detail="Tracked locally across packs"
          />
          <StatCard
            label="Next Event"
            value={manifest.events[0] ? formatCountdown(manifest.events[0].startAt) : 'None scheduled'}
            detail={manifest.events[0]?.title || 'Check Events tab for updates'}
          />
        </div>

        {/* Games & Modpacks Grid */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Your FatGoats Library</h2>
            {featuredPack && (
              <button
                onClick={() => setView('pack', featuredPack.id)}
                className="text-xs font-medium text-[var(--brand-primary)] hover:underline"
              >
                Open featured pack
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {packs.map((pack) => {
              const rec = playtime[pack.id];
              return (
                <button
                  key={pack.id}
                  onClick={() => setView('pack', pack.id)}
                  className="glass-panel group relative overflow-hidden rounded-2xl p-5 text-left transition hover:border-white/20"
                >
                  <div
                    className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full opacity-20 blur-2xl transition group-hover:opacity-35"
                    style={{ backgroundColor: pack.accentColor }}
                  />
                  <div className="flex items-start justify-between gap-3">
                    <img
                      src={pack.iconUrl || '/fatgoats-icon.png'}
                      alt={pack.name}
                      className="h-12 w-12 rounded-xl bg-black/30 object-contain p-1"
                    />
                    <span className="rounded-md bg-white/8 px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                      v{pack.version}
                    </span>
                  </div>
                  <h3 className="font-display mt-4 text-base font-semibold text-white">
                    {pack.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {pack.tagline}
                  </p>
                  <div className="mt-4 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>
                      {pack.kind === 'minecraft' && pack.minecraft
                        ? `${pack.minecraft.loader} ${pack.minecraft.mcVersion}`
                        : pack.kind === 'app'
                          ? 'Desktop App'
                          : 'PC Game'}
                    </span>
                    <span
                      className={
                        appUpdates[pack.id]?.updateAvailable
                          ? 'font-medium text-emerald-300'
                          : installedStates[pack.id]
                            ? 'text-white/80'
                            : 'text-[var(--brand-primary)]'
                      }
                    >
                      {appUpdates[pack.id]?.updateAvailable
                        ? `Update v${appUpdates[pack.id].latestVersion}`
                        : installedStates[pack.id]
                          ? rec?.lastPlayed
                            ? formatRelativeDate(rec.lastPlayed)
                            : 'Installed'
                          : 'Install'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};

const StatCard: React.FC<{ label: string; value: string; detail: string }> = ({
  label,
  value,
  detail,
}) => (
  <div className="glass-panel rounded-2xl p-4">
    <div className="text-xs text-[var(--text-muted)]">{label}</div>
    <div className="font-display mt-1 text-xl font-bold text-white">{value}</div>
    <div className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">{detail}</div>
  </div>
);
