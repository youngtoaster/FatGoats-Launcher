import React, { useEffect, useState } from 'react';
import { ArrowDownCircle, ExternalLink, Gamepad2, LogOut, Send, User, X } from 'lucide-react';
import { useLauncherStore } from '../store/useLauncherStore';
import { launcherApi, openExternalUrl, pickLocalFile } from '../lib/tauri';
import type { DeviceCodePrompt } from '../types/manifest';

export const Modals: React.FC = () => {
  return (
    <>
      <AuthModal />
      <ImportLocalGameModal />
      <FeedbackModal />
      <UpdaterModal />
    </>
  );
};

const AuthModal: React.FC = () => {
  const { authModalOpen, setAuthModalOpen, settings, account, setAccount, pushToast } =
    useLauncherStore();
  const [offlineName, setOfflineName] = useState('FatGoatsPlayer');
  const [prompt, setPrompt] = useState<DeviceCodePrompt | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!prompt) return;
    const id = window.setInterval(async () => {
      try {
        const res = await launcherApi.msPollDeviceCode(settings.microsoftClientId, prompt.deviceCode);
        if (res) {
          setAccount(res);
          setPrompt(null);
          setAuthModalOpen(false);
          pushToast(`Signed in as ${res.username}`, 'success');
        }
      } catch (e) {
        setPrompt(null);
        pushToast('Microsoft sign-in failed', 'error', String(e));
      }
    }, Math.max(3, prompt.interval) * 1000);
    return () => window.clearInterval(id);
  }, [prompt]);

  if (!authModalOpen) return null;

  const startMs = async () => {
    setBusy(true);
    try {
      const p = await launcherApi.msStartDeviceCode(settings.microsoftClientId);
      setPrompt(p);
      await openExternalUrl(p.verificationUri);
    } catch (e) {
      pushToast('Configure Azure Client ID', 'warning', String(e));
    } finally {
      setBusy(false);
    }
  };

  const signInOffline = async () => {
    const acc = await launcherApi.createOfflineAccount(offlineName);
    setAccount(acc);
    setAuthModalOpen(false);
    pushToast(`Local profile ready: ${acc.username}`, 'info');
  };

  return (
    <ModalShell title="Minecraft Account" onClose={() => setAuthModalOpen(false)}>
      {account ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-4">
            <img src={account.skinHeadUrl} alt="" className="h-12 w-12 rounded-lg bg-black/40" />
            <div>
              <div className="font-display text-base font-semibold text-white">
                {account.username}
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                {account.isOfflineDev ? 'Offline testing profile' : 'Microsoft account verified'}
              </div>
            </div>
          </div>
          <button
            onClick={async () => {
              await launcherApi.signOutMinecraft();
              setAccount(null);
              pushToast('Signed out', 'info');
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/35 bg-red-500/12 py-2.5 text-xs font-medium text-red-200 hover:bg-red-500/20"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      ) : prompt ? (
        <div className="space-y-3 text-center">
          <p className="text-xs text-[var(--text-secondary)]">
            Enter this code at <span className="text-white">{prompt.verificationUri}</span>
          </p>
          <div className="rounded-xl bg-black/45 py-4 font-mono text-2xl font-bold tracking-widest text-[var(--brand-primary)]">
            {prompt.userCode}
          </div>
          <button
            onClick={() => void openExternalUrl(prompt.verificationUri)}
            className="inline-flex items-center gap-1.5 text-xs text-[var(--brand-secondary)] hover:underline"
          >
            Open Microsoft Link <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <button
            disabled={busy}
            onClick={() => void startMs()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-secondary)] py-2.5 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50"
          >
            <User className="h-4 w-4" />
            <span>{busy ? 'Requesting code...' : 'Sign in with Microsoft'}</span>
          </button>
          <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
            <span className="h-px flex-1 bg-white/10" />
            <span>Or offline dev profile</span>
            <span className="h-px flex-1 bg-white/10" />
          </div>
          <div className="flex gap-2">
            <input
              value={offlineName}
              onChange={(e) => setOfflineName(e.target.value)}
              placeholder="Username"
              className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 text-xs text-white"
            />
            <button
              onClick={() => void signInOffline()}
              className="rounded-xl bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/15"
            >
              Continue
            </button>
          </div>
        </div>
      )}
    </ModalShell>
  );
};

const ImportLocalGameModal: React.FC = () => {
  const { importModalOpen, setImportModalOpen, addCustomGame, selectCustomGame, pushToast } =
    useLauncherStore();
  const [name, setName] = useState('');
  const [exePath, setExePath] = useState('');
  const [args, setArgs] = useState('');

  if (!importModalOpen) return null;

  const browse = async () => {
    const f = await pickLocalFile([{ name: 'Executables', extensions: ['exe'] }]);
    if (f) {
      setExePath(f);
      if (!name) setName((f.split(/[\\/]/).pop() || 'Game').replace(/\.exe$/i, ''));
    }
  };

  const save = () => {
    if (!name.trim() || !exePath.trim()) return;
    const id = `local-${Date.now().toString(36)}`;
    addCustomGame({
      id,
      name: name.trim(),
      exePath: exePath.trim(),
      args: args.trim(),
      coverUrl: '',
      accentColor: '#2B7CE9',
      addedAt: new Date().toISOString(),
      playtimeMinutes: 0,
    });
    setImportModalOpen(false);
    selectCustomGame(id);
    pushToast('Imported local game', 'success', name.trim());
    setName('');
    setExePath('');
    setArgs('');
  };

  return (
    <ModalShell title="Import Local Game (.exe)" onClose={() => setImportModalOpen(false)}>
      <div className="space-y-3">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Display name"
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 text-xs text-white"
        />
        <div className="flex gap-2">
          <input
            value={exePath}
            onChange={(e) => setExePath(e.target.value)}
            placeholder="C:\Games\MyGame\game.exe"
            className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 font-mono text-xs text-white"
          />
          <button
            onClick={() => void browse()}
            className="rounded-xl bg-white/10 px-3 py-2 text-xs text-white hover:bg-white/15"
          >
            Browse
          </button>
        </div>
        <input
          value={args}
          onChange={(e) => setArgs(e.target.value)}
          placeholder="Optional launch arguments"
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 font-mono text-xs text-white"
        />
        <button
          onClick={save}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] py-2.5 text-xs font-bold text-[#0A0B0F]"
        >
          <Gamepad2 className="h-4 w-4" /> Add to sidebar
        </button>
      </div>
    </ModalShell>
  );
};

const FeedbackModal: React.FC = () => {
  const {
    feedbackModalOpen,
    setFeedbackModalOpen,
    feedbackCrashExcerpt,
    getActiveManifest,
    pushToast,
  } = useLauncherStore();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Bug Report');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  if (!feedbackModalOpen) return null;

  const submit = async () => {
    if (!title.trim() || !message.trim()) return;
    setSending(true);
    try {
      const webhook = getActiveManifest().launcher.discordWebhookUrl || '';
      const res = await launcherApi.submitFeedback(
        webhook,
        title.trim(),
        category,
        message.trim(),
        feedbackCrashExcerpt || undefined
      );
      if (res.startsWith('OPEN_URL:')) {
        await openExternalUrl(res.slice('OPEN_URL:'.length));
        pushToast('Opened GitHub Issue draft', 'info');
      } else {
        pushToast('Feedback submitted', 'success', res);
      }
      setFeedbackModalOpen(false);
      setTitle('');
      setMessage('');
    } catch (e) {
      pushToast('Submit failed', 'error', String(e));
    } finally {
      setSending(false);
    }
  };

  return (
    <ModalShell title="Feedback & Bug Report" onClose={() => setFeedbackModalOpen(false)}>
      <div className="space-y-3">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[#141720] px-3 py-2 text-xs text-white"
        >
          <option>Bug Report</option>
          <option>Mod Suggestion</option>
          <option>Broken File Alert</option>
          <option>Feature Request</option>
        </select>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Short summary"
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 text-xs text-white"
        />
        <textarea
          rows={4}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Describe what happened and how to reproduce it..."
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-black/35 p-3 text-xs text-white"
        />
        {feedbackCrashExcerpt && (
          <div className="rounded-lg bg-amber-500/12 px-3 py-1.5 text-[11px] text-amber-200">
            Latest crash log excerpt attached automatically.
          </div>
        )}
        <button
          disabled={sending}
          onClick={() => void submit()}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] py-2.5 text-xs font-bold text-[#0A0B0F]"
        >
          <Send className="h-3.5 w-3.5" /> {sending ? 'Sending...' : 'Submit report'}
        </button>
      </div>
    </ModalShell>
  );
};

const UpdaterModal: React.FC = () => {
  const { updateInfo, updaterModalOpen, setUpdaterModalOpen, pushToast } = useLauncherStore();
  const [progress, setProgress] = useState<number | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void launcherApi
      .onUpdaterProgress((p) => setProgress(Math.round(p.percent)))
      .then((fn) => {
        unlisten = fn;
      });
    return () => unlisten?.();
  }, []);

  if (!updaterModalOpen || !updateInfo) return null;

  const install = async () => {
    if (!updateInfo.downloadUrl || !updateInfo.assetName) {
      await openExternalUrl(updateInfo.htmlUrl);
      return;
    }
    try {
      setProgress(1);
      await launcherApi.installUpdate(updateInfo.downloadUrl, updateInfo.assetName);
    } catch (e) {
      setProgress(null);
      pushToast('Update failed', 'error', String(e));
    }
  };

  return (
    <ModalShell
      title={`Launcher Update v${updateInfo.latestVersion}`}
      onClose={() => setUpdaterModalOpen(false)}
    >
      <div className="space-y-4">
        <p className="text-xs text-[var(--text-secondary)]">
          Current version: v{updateInfo.currentVersion} → New: v{updateInfo.latestVersion}
        </p>
        {updateInfo.releaseNotes && (
          <pre className="max-h-40 overflow-auto rounded-xl bg-black/40 p-3 font-sans text-xs text-zinc-300">
            {updateInfo.releaseNotes}
          </pre>
        )}
        {progress !== null && (
          <div className="h-2 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-[var(--brand-primary)] transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
        <button
          onClick={() => void install()}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] py-2.5 text-xs font-bold text-[#0A0B0F]"
        >
          <ArrowDownCircle className="h-4 w-4" />
          <span>{progress !== null ? `Downloading (${progress}%)...` : 'Download & Install'}</span>
        </button>
      </div>
    </ModalShell>
  );
};

const ModalShell: React.FC<{
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
    <div className="glass-strong w-full max-w-md rounded-2xl p-6 shadow-2xl">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
        <button
          onClick={onClose}
          className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {children}
    </div>
  </div>
);
