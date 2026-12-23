import React, { useEffect, useState } from 'react';
import {
  ArrowDownCircle,
  Gamepad2,
  LogOut,
  MessageCircle,
  Send,
  X,
} from 'lucide-react';
import { useLauncherStore } from '../store/useLauncherStore';
import { launcherApi, openExternalUrl, pickLocalFile } from '../lib/tauri';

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

/** Launcher Sign-In Modal: Discord & Google (Minecraft Microsoft linking moved to Settings). */
const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    setAuthModalOpen,
    settings,
    socialAccount,
    setSocialAccount,
    pushToast,
    setView,
  } = useLauncherStore();
  const [displayName, setDisplayName] = useState('');
  const [providerPick, setProviderPick] = useState<'discord' | 'google'>('discord');
  const [busy, setBusy] = useState(false);

  if (!authModalOpen) return null;

  const startOauth = async (provider: 'discord' | 'google') => {
    setBusy(true);
    setProviderPick(provider);
    const clientId =
      provider === 'google' ? settings.googleClientId : settings.discordClientId;
    try {
      const url = await launcherApi.getSocialOauthUrl(provider, clientId);
      await openExternalUrl(url);
      pushToast(
        `Opened ${provider === 'google' ? 'Google' : 'Discord'} sign-in`,
        'info',
        'Complete sign-in in your browser.'
      );
    } catch (e) {
      pushToast('OAuth setup note', 'warning', String(e));
    } finally {
      setBusy(false);
    }
  };

  const quickProfile = () => {
    const clean = displayName.trim();
    if (!clean) return;
    setSocialAccount({
      provider: providerPick,
      id: `${providerPick}-${Date.now()}`,
      displayName: clean,
      email: '',
      avatarUrl: '/fatgoats-icon.png',
    });
    setAuthModalOpen(false);
    pushToast(`Signed in as ${clean}`, 'success', `Via ${providerPick === 'google' ? 'Google' : 'Discord'} profile`);
    setDisplayName('');
  };

  return (
    <ModalShell title="Sign in to FatGoats" onClose={() => setAuthModalOpen(false)}>
      {socialAccount ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-4">
            <img
              src={socialAccount.avatarUrl || '/fatgoats-icon.png'}
              alt=""
              className="h-12 w-12 rounded-full bg-black/40 object-cover"
            />
            <div>
              <div className="font-display text-base font-semibold text-white">
                {socialAccount.displayName}
              </div>
              <div className="text-xs capitalize text-[var(--text-secondary)]">
                Signed in with {socialAccount.provider}
              </div>
            </div>
          </div>
          <button
            onClick={() => {
              setSocialAccount(null);
              pushToast('Signed out', 'info');
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/35 bg-red-500/12 py-2.5 text-xs font-medium text-red-200 hover:bg-red-500/20"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          <button
            disabled={busy}
            onClick={() => void startOauth('discord')}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#5865F2] py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Continue with Discord</span>
          </button>

          <button
            disabled={busy}
            onClick={() => void startOauth('google')}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-white/15 bg-white py-2.5 text-sm font-semibold text-[#0A0B0F] transition hover:bg-zinc-200 disabled:opacity-50"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.5 12.27c0-.82-.07-1.64-.22-2.43H12v4.6h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.79Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.27a12 12 0 0 0 0 10.8l4.01-3.1Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.6l4.01 3.1C6.23 6.86 8.88 4.75 12 4.75Z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          <div className="flex items-center gap-2 pt-1 text-[11px] text-[var(--text-muted)]">
            <span className="h-px flex-1 bg-white/10" />
            <span>Or set display name locally</span>
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <div className="flex gap-2">
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your handle"
              className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 text-xs text-white focus:border-[var(--brand-primary)] focus:outline-none"
            />
            <button
              onClick={quickProfile}
              className="rounded-xl bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/15"
            >
              Save
            </button>
          </div>

          <p className="pt-1 text-center text-[11px] text-[var(--text-muted)]">
            Looking to link your Minecraft account?{' '}
            <button
              onClick={() => {
                setAuthModalOpen(false);
                setView('settings');
              }}
              className="text-[var(--brand-primary)] hover:underline"
            >
              Open Settings
            </button>
          </p>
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
