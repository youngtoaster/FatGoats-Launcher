import React, { useEffect, useState } from 'react';
import { AlertCircle, Copy, FileText, RefreshCw, Send } from 'lucide-react';
import type { CrashReportInfo, PackEntry } from '../types/manifest';
import { launcherApi } from '../lib/tauri';
import { useLauncherStore } from '../store/useLauncherStore';
import { formatRelativeDate } from '../lib/format';

export const CrashLogsTab: React.FC<{ pack: PackEntry }> = ({ pack }) => {
  const { pushToast, setFeedbackModalOpen } = useLauncherStore();
  const [reports, setReports] = useState<CrashReportInfo[]>([]);
  const [selected, setSelected] = useState<CrashReportInfo | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const list = await launcherApi.listCrashReports(pack.id);
      setReports(list);
      setSelected(list[0] ?? null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [pack.id]);

  const copyLog = async (text: string) => {
    await navigator.clipboard.writeText(text);
    pushToast('Crash excerpt copied', 'success', 'Ready to paste into FatGoats Discord.');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-sm font-semibold text-white">
            Crash Log Reader & Plain-English Helper
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Automatically parses `crash-reports/` and `latest.log` to flag common fixes.
          </p>
        </div>
        <button
          onClick={() => void load()}
          className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white/5 px-3 py-1.5 text-xs text-white hover:bg-white/10"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {reports.length === 0 ? (
        <div className="glass-panel rounded-2xl p-8 text-center">
          <FileText className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
          <p className="mt-2 text-sm text-white">No crash logs found</p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            If the game exits unexpectedly, FatGoats Launcher will diagnose the log right here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="space-y-2">
            {reports.map((r) => (
              <button
                key={r.path}
                onClick={() => setSelected(r)}
                className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                  selected?.path === r.path
                    ? 'border-[var(--brand-primary)]/50 bg-[var(--brand-primary)]/12 text-white'
                    : 'border-[var(--border-subtle)] bg-white/[0.03] text-[var(--text-secondary)] hover:bg-white/[0.06]'
                }`}
              >
                <div className="truncate font-medium">{r.filename}</div>
                <div className="mt-0.5 text-[11px] opacity-75">
                  {formatRelativeDate(r.modifiedAt)}
                </div>
              </button>
            ))}
          </div>

          {selected && (
            <div className="glass-panel space-y-4 rounded-2xl p-5 lg:col-span-2">
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4">
                <div className="flex items-start gap-2.5 text-sm font-medium text-amber-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{selected.summary}</span>
                </div>
                <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-amber-100/85">
                  {selected.likelyCauses.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => void copyLog(selected.rawExcerpt)}
                  className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/15"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy for Discord</span>
                </button>
                <button
                  onClick={() => setFeedbackModalOpen(true, selected.rawExcerpt)}
                  className="flex items-center gap-1.5 rounded-lg bg-[var(--brand-primary)]/15 px-3 py-1.5 text-xs font-medium text-[var(--brand-primary)] hover:bg-[var(--brand-primary)]/25"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Send as bug report</span>
                </button>
              </div>

              <pre className="scrollbar-thin max-h-72 overflow-auto rounded-xl bg-black/50 p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
                {selected.rawExcerpt}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
