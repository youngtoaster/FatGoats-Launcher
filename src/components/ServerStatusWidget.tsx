import React, { useEffect, useState } from 'react';
import { Activity, RefreshCw, Users, Wifi, WifiOff, X } from 'lucide-react';
import type { NetworkDiagnostics, ServerStatus } from '../types/manifest';
import { launcherApi } from '../lib/tauri';

interface Props {
  address: string;
  port: number;
}

export const ServerStatusWidget: React.FC<Props> = ({ address, port }) => {
  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPlayers, setShowPlayers] = useState(false);
  const [diagOpen, setDiagOpen] = useState(false);
  const [diag, setDiag] = useState<NetworkDiagnostics | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);

  const refresh = async () => {
    if (!address) return;
    setLoading(true);
    try {
      const res = await launcherApi.pingServer(address, port);
      setStatus(res);
    } finally {
      setLoading(false);
    }
  };

  const runDiag = async () => {
    setDiagOpen(true);
    setDiagLoading(true);
    try {
      const res = await launcherApi.runDiagnostics(address, port);
      setDiag(res);
    } finally {
      setDiagLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => void refresh(), 45000);
    return () => window.clearInterval(id);
  }, [address, port]);

  if (!address) return null;

  return (
    <div className="relative flex items-center gap-2">
      <div
        className="glass-panel relative flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs"
        onMouseEnter={() => setShowPlayers(true)}
        onMouseLeave={() => setShowPlayers(false)}
      >
        <span
          className={`flex items-center gap-1.5 font-medium ${
            status?.online ? 'text-emerald-400' : 'text-zinc-400'
          }`}
        >
          {status?.online ? (
            <Wifi className="h-3.5 w-3.5" />
          ) : (
            <WifiOff className="h-3.5 w-3.5" />
          )}
          {status?.online ? 'Online' : loading ? 'Checking...' : 'Offline'}
        </span>

        <span className="h-3.5 w-px bg-white/15" />

        <span className="flex items-center gap-1 text-white">
          <Users className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
          {status?.online ? `${status.playersOnline} / ${status.playersMax}` : '—'}
        </span>

        {status?.online && (
          <>
            <span className="h-3.5 w-px bg-white/15" />
            <span className="font-mono text-[11px] text-[var(--text-secondary)]">
              {status.pingMs} ms
            </span>
          </>
        )}

        <button
          onClick={() => void refresh()}
          title="Refresh server status"
          className="ml-0.5 text-[var(--text-muted)] transition hover:text-white"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>

        {/* Hover Player Preview Popover */}
        {showPlayers && status && (
          <div className="glass-strong absolute left-0 top-full z-40 mt-2 w-64 rounded-xl p-3 shadow-2xl">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span className="font-mono">{address}:{port}</span>
              <span>{status.versionName || 'MC'}</span>
            </div>
            {status.motd && (
              <p className="mt-1.5 text-xs text-white/90">{status.motd}</p>
            )}
            <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
              {status.online && status.playerSample.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {status.playerSample.map((p) => (
                    <span
                      key={p.id || p.name}
                      className="flex items-center gap-1.5 rounded-md bg-white/8 px-2 py-0.5 text-[11px] text-white"
                    >
                      <img
                        src={`https://mc-heads.net/head/${encodeURIComponent(p.name)}/16`}
                        alt=""
                        className="h-3.5 w-3.5 rounded-sm"
                      />
                      {p.name}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[var(--text-muted)]">
                  {status.online
                    ? 'No player names broadcast right now.'
                    : status.error || 'Server did not respond.'}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Compact Network Diagnostics Button */}
      <button
        onClick={() => void runDiag()}
        title="Run network & latency diagnostics"
        className="glass-panel flex h-[34px] w-[34px] items-center justify-center rounded-xl text-[var(--text-secondary)] transition hover:border-white/25 hover:text-white"
      >
        <Activity className="h-4 w-4" />
      </button>

      {/* Diagnostics Modal */}
      {diagOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="glass-strong w-full max-w-md rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-white">
                Network Diagnostics
              </h3>
              <button
                onClick={() => setDiagOpen(false)}
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 font-mono text-xs text-[var(--text-muted)]">
              {address}:{port}
            </p>

            {diagLoading ? (
              <div className="py-10 text-center text-sm text-[var(--text-secondary)]">
                Sending 5 TCP connectivity probes...
              </div>
            ) : diag ? (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-3 gap-2.5">
                  <MiniMetric label="Avg Ping" value={diag.tcpReachable ? `${Math.round(diag.avgLatencyMs)} ms` : '—'} />
                  <MiniMetric label="Packet Loss" value={`${diag.packetLossPercent.toFixed(0)}%`} />
                  <MiniMetric label="Port" value={diag.tcpReachable ? 'Open' : 'Blocked'} />
                </div>
                <div className="flex items-end gap-2 rounded-xl bg-black/30 p-3">
                  {diag.samplesMs.map((ms, i) => (
                    <div key={i} className="flex flex-1 flex-col items-center gap-1">
                      <div className="flex h-12 w-full items-end rounded bg-white/5">
                        <div
                          className={`w-full rounded ${ms === null ? 'bg-red-500/70' : 'bg-emerald-400'}`}
                          style={{ height: ms === null ? '100%' : `${Math.max(18, Math.min(100, ms))}%` }}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        {ms === null ? 'drop' : `${ms}ms`}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {diag.diagnosis}
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => void runDiag()}
                    className="rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs text-white hover:bg-white/10"
                  >
                    Run again
                  </button>
                  <button
                    onClick={() => setDiagOpen(false)}
                    className="rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-[#0A0B0F]"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};

const MiniMetric: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-xl bg-white/[0.04] p-3">
    <div className="text-[11px] text-[var(--text-muted)]">{label}</div>
    <div className="font-display mt-0.5 text-base font-bold text-white">{value}</div>
  </div>
);
