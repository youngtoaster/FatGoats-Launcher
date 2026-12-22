import React, { useEffect, useState } from 'react';
import { Bell, BellRing, Calendar, Clock, MessageCircle, Swords, Users, RefreshCw } from 'lucide-react';
import { useLauncherStore } from '../store/useLauncherStore';
import { formatCountdown } from '../lib/format';
import { openExternalUrl } from '../lib/tauri';
import { DISCORD_URL } from '../data/fallbackManifest';

export const EventsCalendarView: React.FC = () => {
  const { getActiveManifest, reminders, toggleReminder, setView, pushToast } = useLauncherStore();
  const manifest = getActiveManifest();
  const [, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="h-full overflow-y-auto scrollbar-thin p-6 lg:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-white">
              Events & Tournament Calendar
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Community nights, competitive brackets, and server ladder resets.
            </p>
          </div>
          <button
            onClick={() => void openExternalUrl(manifest.launcher.discordUrl || DISCORD_URL)}
            className="flex items-center gap-2 rounded-xl bg-[#5865F2] px-4 py-2 text-sm font-medium text-white transition hover:brightness-110"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Join FatGoats Discord</span>
          </button>
        </div>

        <div className="space-y-4">
          {manifest.events.map((evt) => {
            const reminded = reminders.includes(evt.id);
            const Icon =
              evt.kind === 'tournament' ? Swords : evt.kind === 'wipe' ? RefreshCw : Users;
            return (
              <div
                key={evt.id}
                className="glass-panel flex flex-col gap-4 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-primary)]/15 text-[var(--brand-primary)]">
                    <Icon className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-semibold text-white">{evt.title}</h2>
                      <span className="rounded-md bg-white/8 px-2 py-0.5 text-[11px] capitalize text-[var(--text-secondary)]">
                        {evt.kind}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">{evt.description}</p>
                    <p className="mt-2 text-xs text-[var(--text-muted)]">
                      Rules: {evt.rules}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
                      <span className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" />
                        {new Date(evt.startAt).toLocaleString()}
                      </span>
                      <span className="flex items-center gap-1.5 font-mono text-[var(--brand-primary)]">
                        <Clock className="h-3.5 w-3.5" />
                        {formatCountdown(evt.startAt)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    onClick={() => {
                      toggleReminder(evt.id);
                      pushToast(
                        reminded ? 'Reminder removed' : 'Reminder saved',
                        'info',
                        evt.title
                      );
                    }}
                    className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                      reminded
                        ? 'border-[var(--brand-primary)]/40 bg-[var(--brand-primary)]/15 text-[var(--brand-primary)]'
                        : 'border-[var(--border-subtle)] bg-white/5 text-white hover:bg-white/10'
                    }`}
                  >
                    {reminded ? <BellRing className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
                    <span>{reminded ? 'Reminded' : 'Remind me'}</span>
                  </button>
                  {evt.packId && (
                    <button
                      onClick={() => setView('pack', evt.packId)}
                      className="rounded-xl bg-white/10 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-white/15"
                    >
                      View pack
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
