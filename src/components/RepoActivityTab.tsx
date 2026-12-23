import React, { useEffect, useState } from 'react';
import { Bug, ExternalLink, GitBranch, RefreshCw, Tag } from 'lucide-react';
import type { GitHubRepoActivity, PackEntry } from '../types/manifest';
import { launcherApi, openExternalUrl } from '../lib/tauri';
import { formatRelativeDate } from '../lib/format';

export const RepoActivityTab: React.FC<{ pack: PackEntry }> = ({ pack }) => {
  const [activity, setActivity] = useState<GitHubRepoActivity | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'releases' | 'issues'>('releases');

  const load = async () => {
    if (!pack.githubRepo?.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const data = await launcherApi.fetchRepoActivity(pack.githubRepo);
      setActivity(data);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [pack.id, pack.githubRepo]);

  if (!pack.githubRepo?.trim()) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <GitBranch className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
        <p className="mt-2 text-sm font-medium text-white">No GitHub repository linked</p>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Link a GitHub URL inside Admin Studio to automatically pull release changelogs and bug reports here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSubTab('releases')}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
              subTab === 'releases'
                ? 'bg-[var(--brand-primary)]/20 text-[var(--brand-primary)]'
                : 'bg-white/5 text-[var(--text-secondary)] hover:text-white'
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            <span>Changelogs ({activity?.releases.length ?? 0})</span>
          </button>
          <button
            onClick={() => setSubTab('issues')}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
              subTab === 'issues'
                ? 'bg-amber-500/20 text-amber-300'
                : 'bg-white/5 text-[var(--text-secondary)] hover:text-white'
            }`}
          >
            <Bug className="h-3.5 w-3.5" />
            <span>Bugs & Issues ({activity?.openBugsCount ?? 0} open)</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => void openExternalUrl(`https://github.com/${pack.githubRepo}`)}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white/5 px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>{pack.githubRepo}</span>
          </button>
          <button
            onClick={() => void load()}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white/5 px-3 py-1.5 text-xs text-white hover:bg-white/10"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-4 text-xs text-red-200">
          {error}
        </div>
      )}

      {loading && !activity ? (
        <div className="glass-panel rounded-2xl p-8 text-center text-xs text-[var(--text-secondary)]">
          Fetching releases and issues from GitHub...
        </div>
      ) : subTab === 'releases' ? (
        <div className="space-y-3">
          {activity?.releases.length === 0 && (
            <div className="glass-panel rounded-2xl p-6 text-xs text-[var(--text-muted)]">
              No releases published on {pack.githubRepo} yet.
            </div>
          )}
          {activity?.releases.map((rel) => (
            <div key={rel.tagName} className="glass-panel rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[var(--brand-primary)]/20 px-2 py-0.5 font-mono text-xs font-semibold text-[var(--brand-primary)]">
                    {rel.tagName}
                  </span>
                  <h3 className="font-display text-sm font-semibold text-white">{rel.name}</h3>
                  {rel.prerelease && (
                    <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] text-sky-300">
                      Pre-release
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
                  <span>{rel.publishedAt ? formatRelativeDate(rel.publishedAt) : ''}</span>
                  <button
                    onClick={() => void openExternalUrl(rel.htmlUrl)}
                    className="text-[var(--text-secondary)] hover:text-white"
                    title="View on GitHub"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              {rel.body && (
                <pre className="mt-3 whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--text-secondary)]">
                  {rel.body}
                </pre>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2.5">
          {activity?.issues.length === 0 && (
            <div className="glass-panel rounded-2xl p-6 text-xs text-[var(--text-muted)]">
              No open or closed issues reported on {pack.githubRepo}.
            </div>
          )}
          {activity?.issues.map((iss) => (
            <button
              key={iss.number}
              onClick={() => void openExternalUrl(iss.htmlUrl)}
              className="glass-panel flex w-full items-center justify-between gap-4 rounded-xl p-4 text-left transition hover:border-white/20"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase ${
                      iss.state === 'open'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-zinc-500/25 text-zinc-300'
                    }`}
                  >
                    {iss.state}
                  </span>
                  <span className="truncate text-sm font-medium text-white">{iss.title}</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                  <span>#{iss.number} by {iss.author}</span>
                  <span>· {formatRelativeDate(iss.createdAt)}</span>
                  {iss.labels.slice(0, 3).map((l) => (
                    <span key={l} className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                      {l}
                    </span>
                  ))}
                </div>
              </div>
              <ExternalLink className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
