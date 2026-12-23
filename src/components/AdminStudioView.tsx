import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  History,
  Image as ImageIcon,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import type {
  LauncherManifest,
  LoaderType,
  ManifestFile,
  PackEntry,
  PackKind,
  ReleaseChannel,
  SeasonalTheme,
} from '../types/manifest';
import { useLauncherStore } from '../store/useLauncherStore';
import { launcherApi, openExternalUrl, pickLocalFile } from '../lib/tauri';
import { buildChangelogDiff } from '../lib/diff';
import { formatBytes } from '../lib/format';

export const AdminStudioView: React.FC = () => {
  const {
    manifest,
    draftManifest,
    setDraftManifest,
    setPreviewMode,
    adminSession,
    setAdminSession,
    setAdminUnlocked,
    setView,
    pushToast,
    loadManifest,
    refreshInstalledAndUpdates,
  } = useLauncherStore();

  const [tokenInput, setTokenInput] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [channel, setChannel] = useState<ReleaseChannel>('stable');
  const [editingPackIdx, setEditingPackIdx] = useState<number>(0);
  const [publishing, setPublishing] = useState(false);
  const [commitNote, setCommitNote] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [highlightTokenBox, setHighlightTokenBox] = useState(false);
  const tokenBoxRef = React.useRef<HTMLDivElement>(null);

  // GitHub Auto-Pull state
  const [githubPullUrl, setGithubPullUrl] = useState('');
  const [pullingRepo, setPullingRepo] = useState(false);

  // Minecraft live version pickers
  const [mcVersions, setMcVersions] = useState<string[]>([
    '1.21.4',
    '1.21.1',
    '1.20.6',
    '1.20.4',
    '1.20.1',
    '1.19.4',
    '1.19.2',
  ]);
  const [loaderVersions, setLoaderVersions] = useState<string[]>([]);
  const [installingMc, setInstallingMc] = useState(false);

  const draft: LauncherManifest = draftManifest ?? structuredClone(manifest);
  const isOwner = adminSession?.role === 'owner';
  const activePack = draft.packs[editingPackIdx];

  useEffect(() => {
    if (!draftManifest) {
      setDraftManifest(structuredClone(manifest));
    }
    if (!adminSession) {
      void launcherApi
        .adminCheckSavedSession(manifest)
        .then((s) => {
          if (s) setAdminSession(s);
        })
        .catch(() => {});
    }
    void launcherApi
      .fetchMcVersions()
      .then((vers) => {
        if (vers.length > 0) setMcVersions(vers);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!activePack) return;
    setGithubPullUrl(activePack.githubRepo || '');
    if (activePack.kind === 'minecraft' && activePack.minecraft) {
      void launcherApi
        .fetchLoaderVersions(activePack.minecraft.loader, activePack.minecraft.mcVersion)
        .then((res) => setLoaderVersions(res.versions))
        .catch(() => setLoaderVersions([]));
    }
  }, [editingPackIdx, activePack?.minecraft?.loader, activePack?.minecraft?.mcVersion]);

  const updateDraft = (fn: (m: LauncherManifest) => void) => {
    const clone = structuredClone(draft);
    fn(clone);
    setDraftManifest(clone);
  };

  const loginGitHub = async () => {
    if (!tokenInput.trim()) return;
    setLoggingIn(true);
    try {
      const session = await launcherApi.adminLogin(tokenInput.trim(), manifest);
      setAdminSession(session);
      setTokenInput('');
      if (session.authenticated) {
        pushToast(`GitHub sync ready: ${session.githubUsername}`, 'success', `Role: ${session.role}`);
      } else {
        pushToast('Read-only token', 'warning', 'Not listed as an Owner or Pack Editor.');
      }
    } catch (e) {
      pushToast('GitHub verification failed', 'error', String(e));
    } finally {
      setLoggingIn(false);
    }
  };

  const logoutGitHub = async () => {
    await launcherApi.adminLogout();
    setAdminSession(null);
    pushToast('GitHub token cleared', 'info');
  };

  const addEntry = (kind: PackKind) => {
    const id = `${kind}-${Date.now().toString(36)}`;
    const newPack: PackEntry = {
      id,
      name:
        kind === 'minecraft'
          ? 'New Minecraft Modpack'
          : kind === 'app'
            ? 'New Desktop App'
            : 'New PC Game',
      tagline: 'Describe this release in one crisp sentence.',
      description: 'Full description shown on the Overview tab.',
      kind,
      version: '1.0.0',
      githubRepo: '',
      accentColor: kind === 'minecraft' ? '#F0A52B' : kind === 'app' ? '#38BDF8' : '#10B981',
      secondaryColor: '#2B7CE9',
      iconUrl: '/fatgoats-icon.png',
      logoUrl: '',
      heroImageUrl: '',
      sortOrder: draft.packs.length + 1,
      hidden: false,
      supportsBeta: true,
      defaultLaunchMode: kind === 'minecraft' ? 'auto-join' : 'main-menu',
      maintenance: { enabled: false, message: '' },
      recommendedSpecs: {
        minRamMb: 4096,
        recommendedRamMb: 6144,
        diskSpaceMb: 2000,
        cpuHint: 'Quad-core 3.0 GHz+',
      },
      minecraft:
        kind === 'minecraft'
          ? {
              mcVersion: '1.20.1',
              loader: 'forge',
              loaderVersion: '47.3.0',
              javaMajor: 17,
              serverAddress: 'mc.fatgoats.xyz',
              serverPort: 25565,
            }
          : undefined,
      generic:
        kind !== 'minecraft'
          ? {
              executable: 'App.exe',
              args: [],
              archiveFormat: 'zip',
            }
          : undefined,
      files: [],
      changelog: '',
    };
    updateDraft((m) => {
      m.packs.push(newPack);
    });
    setEditingPackIdx(draft.packs.length);
  };

  const handleAutoPull = async () => {
    if (!githubPullUrl.trim() || !activePack) return;
    setPullingRepo(true);
    try {
      const data = await launcherApi.githubAutoPull(githubPullUrl.trim());
      updateDraft((m) => {
        const p = m.packs[editingPackIdx];
        p.githubRepo = data.slug;
        p.name = data.name || p.name;
        if (data.description) {
          p.description = data.description;
          p.tagline = data.description.slice(0, 120);
        }
        p.version = data.latestVersion || p.version;
        if (data.iconUrl && !p.iconUrl?.startsWith('https://raw.githubusercontent.com/youngtoaster/FatGoats-Launcher')) {
          p.iconUrl = data.iconUrl;
        }
        if (data.heroImageUrl) p.heroImageUrl = data.heroImageUrl;
        if (data.changelog) p.changelog = data.changelog;
        if (data.files.length > 0) p.files = data.files;
        if (data.detectedExecutable && p.kind !== 'minecraft') {
          p.generic = {
            executable: data.detectedExecutable,
            args: p.generic?.args ?? [],
            archiveFormat: 'zip',
          };
        }
      });
      pushToast(
        `Auto-pulled ${data.slug}`,
        'success',
        `Loaded v${data.latestVersion} · ${data.files.length} file(s), ${data.releases.length} release(s), ${data.issues.length} issue(s).`
      );
    } catch (e) {
      pushToast('GitHub pull failed', 'error', String(e));
    } finally {
      setPullingRepo(false);
    }
  };

  const uploadCustomImage = async (field: 'iconUrl' | 'heroImageUrl' | 'logoUrl') => {
    if (!activePack) return;
    const localPath = await pickLocalFile([
      { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'] },
    ]);
    if (!localPath) return;
    try {
      const name = localPath.split(/[\\/]/).pop() || 'image.png';
      const repoRel = `packs/${activePack.id}/art/${field}-${name}`;
      if (!adminSession?.authenticated) {
        pushToast('Sign in with GitHub token first', 'warning', 'A scoped GitHub token is required to upload art to the repo.');
        return;
      }
      const url = await launcherApi.adminUploadAsset(
        localPath,
        repoRel,
        `chore(art): upload ${field} for ${activePack.id}`
      );
      updateDraft((m) => {
        m.packs[editingPackIdx][field] = url;
      });
      pushToast('Image uploaded', 'success', name);
    } catch (e) {
      pushToast('Upload failed', 'error', String(e));
    }
  };

  const movePack = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= draft.packs.length) return;
    updateDraft((m) => {
      const [item] = m.packs.splice(idx, 1);
      m.packs.splice(nextIdx, 0, item);
      m.packs.forEach((p, i) => {
        p.sortOrder = i + 1;
      });
    });
    setEditingPackIdx(nextIdx);
  };

  const stageAndHashFile = async () => {
    if (!activePack) return;
    const localPath = await pickLocalFile([
      { name: 'Mods, Archives & Assets', extensions: ['jar', 'zip', 'exe', 'msi', 'png', 'jpg', 'toml'] },
    ]);
    if (!localPath) return;

    try {
      const [hash, size] = await launcherApi.hashLocalFile(localPath);
      const name = localPath.split(/[\\/]/).pop() || 'file.bin';
      const isMod = name.endsWith('.jar');
      const isExe = name.endsWith('.exe') || name.endsWith('.msi');
      const isZip = name.endsWith('.zip');
      const repoRel = `packs/${activePack.id}/${isMod ? 'mods/' : ''}${name}`;

      let url = `https://raw.githubusercontent.com/youngtoaster/FatGoats-Launcher/main/${repoRel}`;
      if (adminSession?.authenticated) {
        url = await launcherApi.adminUploadAsset(
          localPath,
          repoRel,
          `chore(assets): upload ${name} for ${activePack.id}`
        );
      }

      const newFile: ManifestFile = {
        path: isMod ? `mods/${name}` : name,
        url,
        sha256: hash,
        size,
        optional: false,
        kind: isMod ? 'mod' : isExe ? 'binary' : isZip ? 'archive' : 'asset',
        description: `Uploaded via Admin Studio (${formatBytes(size)})`,
      };

      updateDraft((m) => {
        m.packs[editingPackIdx].files.push(newFile);
      });
      pushToast('File staged & hashed', 'success', `${name} · sha256:${hash.slice(0, 10)}`);
    } catch (e) {
      pushToast('Upload failed', 'error', String(e));
    }
  };

  const testDownloadMc = async () => {
    if (!activePack?.minecraft) return;
    setInstallingMc(true);
    try {
      const msg = await launcherApi.installMcRuntime(
        activePack.minecraft.mcVersion,
        activePack.minecraft.loader,
        activePack.minecraft.loaderVersion,
        activePack.minecraft.javaMajor
      );
      pushToast('Minecraft runtime ready', 'success', msg);
    } catch (e) {
      pushToast('Runtime download failed', 'error', String(e));
    } finally {
      setInstallingMc(false);
    }
  };

  const publish = async () => {
    if (!adminSession?.authenticated) {
      setHighlightTokenBox(true);
      tokenBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => setHighlightTokenBox(false), 3500);
      pushToast(
        'Connect GitHub first',
        'warning',
        'Paste a GitHub token in the highlighted box below so Publish Changes can push updates to GitHub.'
      );
      return;
    }
    setPublishing(true);
    try {
      const autoDiff = buildChangelogDiff(manifest, draft);
      const next: LauncherManifest = {
        ...draft,
        channel,
        updatedAt: new Date().toISOString(),
        publishedBy: adminSession.githubUsername,
        history: [
          {
            version: draft.manifestVersion,
            publishedAt: new Date().toISOString(),
            publishedBy: adminSession.githubUsername,
            channel,
            summary: commitNote.trim() || autoDiff.split('\n')[1] || 'Catalog update',
            snapshotPath: `manifests/history/${channel}-${draft.manifestVersion}.json`,
          },
          ...draft.history.slice(0, 19),
        ],
      };
      const msg = await launcherApi.adminPublishManifest(
        next,
        channel,
        commitNote.trim() || `chore(manifest): publish ${channel} v${next.manifestVersion} by ${adminSession.githubUsername}`
      );
      setDraftManifest(next);
      setCommitNote('');
      await Promise.all([loadManifest(channel), refreshInstalledAndUpdates()]);
      pushToast('Published to GitHub!', 'success', `${msg} Other devices will auto-update on startup.`);
    } catch (e) {
      pushToast('Publish failed', 'error', String(e));
    } finally {
      setPublishing(false);
    }
  };

  const rollbackTo = async (snapshotPath: string, version: string) => {
    try {
      const snap = await launcherApi.adminFetchSnapshot(snapshotPath);
      setDraftManifest(snap);
      pushToast(`Loaded snapshot v${version}`, 'info', 'Review and click Publish Changes to roll back.');
    } catch (e) {
      pushToast('Could not fetch snapshot', 'error', String(e));
    }
  };

  const diffPreview = buildChangelogDiff(manifest, draft);

  return (
    <div className="h-full overflow-y-auto scrollbar-thin p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--brand-primary)]/15 text-[var(--brand-primary)]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-white">Admin Studio</h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Add Games, Apps, or Minecraft Modpacks — auto-syncs to GitHub so every device updates on launch.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                setPreviewMode(true, draft);
                setView('home');
                pushToast('Dry-run preview enabled', 'info', 'Browse the launcher to test your draft live.');
              }}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/10"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Preview changes</span>
            </button>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as ReleaseChannel)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[#141720] px-3 py-2 text-xs text-white"
            >
              <option value="stable">Publish to Stable</option>
              <option value="beta">Publish to Beta</option>
            </select>
            <button
              disabled={publishing}
              onClick={() => void publish()}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                adminSession?.authenticated
                  ? 'bg-[var(--brand-primary)] text-[#0A0B0F] hover:brightness-110'
                  : 'border border-[var(--brand-primary)]/45 bg-[var(--brand-primary)]/25 text-amber-100 hover:bg-[var(--brand-primary)]/35'
              } disabled:opacity-50`}
            >
              {publishing
                ? 'Publishing...'
                : adminSession?.authenticated
                  ? 'Publish Changes'
                  : 'Publish (Connect GitHub)'}
            </button>
            <button
              onClick={() => {
                setAdminUnlocked(false);
                setView('home');
              }}
              className="rounded-xl border border-white/10 px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-white"
              title="Lock Admin Studio"
            >
              Lock
            </button>
          </div>
        </div>

        {/* GitHub Two-Way Sync Token */}
        {!adminSession?.authenticated ? (
          <div
            ref={tokenBoxRef}
            className={`glass-panel rounded-2xl p-5 transition ${
              highlightTokenBox
                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)]/12 ring-2 ring-[var(--brand-primary)]/40'
                : 'border-amber-500/30'
            }`}
          >
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-4 w-4 text-[var(--brand-primary)]" />
              <div className="flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold text-white">
                    Step 1 — Connect GitHub Token to Publish & Auto-Pull Private Repos
                  </h2>
                  <button
                    onClick={() =>
                      void openExternalUrl(
                        'https://github.com/settings/personal-access-tokens/new'
                      )
                    }
                    className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/10"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Create token on GitHub</span>
                  </button>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Saved securely in Windows Credential Manager (never embedded in the .exe). Grant repository permission <strong className="text-white">Contents: Read and write</strong> on <span className="font-mono text-white">youngtoaster/FatGoats-Launcher</span> (and read access to any private repo you want to Auto-Pull).
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <input
                    type="password"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="github_pat_..."
                    className="min-w-[240px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-black/40 px-3.5 py-2 font-mono text-xs text-white focus:border-[var(--brand-primary)] focus:outline-none"
                  />
                  <button
                    disabled={loggingIn || !tokenInput.trim()}
                    onClick={() => void loginGitHub()}
                    className="rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-[#0A0B0F] disabled:opacity-50"
                  >
                    {loggingIn ? 'Verifying...' : 'Connect GitHub'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="glass-panel flex items-center justify-between rounded-2xl px-5 py-3">
            <div className="flex items-center gap-3">
              {adminSession.avatarUrl && (
                <img src={adminSession.avatarUrl} alt="" className="h-8 w-8 rounded-full" />
              )}
              <div>
                <div className="text-sm font-medium text-white">
                  GitHub Connected: {adminSession.githubUsername}
                </div>
                <div className="text-[11px] capitalize text-[var(--brand-primary)]">
                  {adminSession.role === 'owner' ? 'Owner (Full Access)' : 'Pack Editor'}
                </div>
              </div>
            </div>
            <button
              onClick={() => void logoutGitHub()}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" /> Disconnect
            </button>
          </div>
        )}

        {/* Global Controls */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="glass-panel rounded-2xl p-4">
            <label className="text-xs text-[var(--text-muted)]">
              Seasonal Theme {!isOwner && '(Owner)'}
            </label>
            <select
              value={draft.theme.active}
              onChange={(e) =>
                updateDraft((m) => {
                  m.theme.active = e.target.value as SeasonalTheme;
                })
              }
              className="mt-2 w-full rounded-xl border border-[var(--border-subtle)] bg-[#141720] px-3 py-2 text-xs text-white"
            >
              <option value="default">Default Dark (Obsidian Forge)</option>
              <option value="halloween">Halloween (Harvest Dusk)</option>
              <option value="christmas">Christmas (Winter Cabin)</option>
              <option value="tournament">Tournament Mode (Arena Gold)</option>
            </select>
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <label className="text-xs text-[var(--text-muted)]">Manifest Version</label>
            <input
              value={draft.manifestVersion}
              onChange={(e) =>
                updateDraft((m) => {
                  m.manifestVersion = e.target.value;
                })
              }
              className="mt-2 w-full rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 font-mono text-xs text-white"
            />
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <Wrench className="h-3.5 w-3.5" /> Global Maintenance
              </label>
              <input
                type="checkbox"
                checked={draft.maintenance.enabled}
                onChange={(e) =>
                  updateDraft((m) => {
                    m.maintenance.enabled = e.target.checked;
                  })
                }
                className="h-4 w-4 accent-amber-500"
              />
            </div>
            <input
              value={draft.maintenance.message}
              onChange={(e) =>
                updateDraft((m) => {
                  m.maintenance.message = e.target.value;
                })
              }
              placeholder="Updating to v1.4 — back in 10 min!"
              className="mt-2 w-full rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 text-xs text-white"
            />
          </div>
        </div>

        {/* Library List & Overhauled Editor */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="glass-panel space-y-2 rounded-2xl p-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-white">Library Catalog</h2>
            </div>
            {/* Add Modpack / Game / App buttons */}
            <div className="mb-3 grid grid-cols-3 gap-1.5">
              <button
                onClick={() => addEntry('minecraft')}
                className="flex items-center justify-center gap-1 rounded-lg bg-[var(--brand-primary)]/15 px-2 py-1.5 text-[11px] font-medium text-[var(--brand-primary)] hover:bg-[var(--brand-primary)]/25"
              >
                <Plus className="h-3 w-3" /> MC Pack
              </button>
              <button
                onClick={() => addEntry('game')}
                className="flex items-center justify-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-1.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25"
              >
                <Plus className="h-3 w-3" /> Game
              </button>
              <button
                onClick={() => addEntry('app')}
                className="flex items-center justify-center gap-1 rounded-lg bg-sky-500/15 px-2 py-1.5 text-[11px] font-medium text-sky-300 hover:bg-sky-500/25"
              >
                <Plus className="h-3 w-3" /> App
              </button>
            </div>

            {draft.packs.map((p, idx) => (
              <div
                key={p.id}
                onClick={() => setEditingPackIdx(idx)}
                className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 transition ${
                  idx === editingPackIdx
                    ? 'border-[var(--brand-primary)]/50 bg-[var(--brand-primary)]/12'
                    : 'border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.05]'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-white">{p.name}</div>
                  <div className="text-[11px] capitalize text-[var(--text-muted)]">
                    v{p.version} · {p.kind}
                  </div>
                </div>
                <div className="flex items-center gap-0.5">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      movePack(idx, -1);
                    }}
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-white/10 hover:text-white"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      movePack(idx, 1);
                    }}
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-white/10 hover:text-white"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      updateDraft((m) => {
                        m.packs[idx].hidden = !m.packs[idx].hidden;
                      });
                    }}
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-white/10 hover:text-white"
                  >
                    {p.hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {activePack && (
            <div className="glass-panel space-y-5 rounded-2xl p-5 lg:col-span-2">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-white">
                  Editing: {activePack.name}
                </h2>
                <button
                  onClick={() => {
                    updateDraft((m) => {
                      m.packs.splice(editingPackIdx, 1);
                    });
                    setEditingPackIdx(0);
                  }}
                  className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>

              {/* GitHub Auto-Pull Bar */}
              <div className="rounded-2xl border border-[var(--brand-secondary)]/30 bg-[var(--brand-secondary)]/10 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <GitBranch className="h-4 w-4 text-[var(--brand-secondary)]" />
                  <span>Auto-Pull from GitHub Repository</span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  Paste any GitHub repo URL to auto-fill description, latest release version, assets (with SHA-256), changelog, issues, icon, and hero preview image.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <input
                    value={githubPullUrl}
                    onChange={(e) => setGithubPullUrl(e.target.value)}
                    placeholder="https://github.com/youngtoaster/fatgoats-tcg-forge"
                    className="min-w-[240px] flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white focus:border-[var(--brand-secondary)] focus:outline-none"
                  />
                  <button
                    disabled={pullingRepo || !githubPullUrl.trim()}
                    onClick={() => void handleAutoPull()}
                    className="rounded-xl bg-[var(--brand-secondary)] px-4 py-2 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
                  >
                    {pullingRepo ? 'Pulling...' : 'Auto-Pull Data'}
                  </button>
                </div>
              </div>

              {/* Basic Fields */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field label="Name">
                  <input
                    value={activePack.name}
                    onChange={(e) =>
                      updateDraft((m) => {
                        m.packs[editingPackIdx].name = e.target.value;
                      })
                    }
                    className="input-dark"
                  />
                </Field>
                <Field label="Type">
                  <select
                    value={activePack.kind}
                    onChange={(e) =>
                      updateDraft((m) => {
                        const k = e.target.value as PackKind;
                        m.packs[editingPackIdx].kind = k;
                        if (k === 'minecraft' && !m.packs[editingPackIdx].minecraft) {
                          m.packs[editingPackIdx].minecraft = {
                            mcVersion: '1.20.1',
                            loader: 'forge',
                            loaderVersion: '47.3.0',
                            javaMajor: 17,
                            serverAddress: '',
                            serverPort: 25565,
                          };
                        }
                        if (k !== 'minecraft' && !m.packs[editingPackIdx].generic) {
                          m.packs[editingPackIdx].generic = { executable: 'App.exe', args: [] };
                        }
                      })
                    }
                    className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[#141720] px-2.5 text-xs text-white"
                  >
                    <option value="minecraft">Minecraft Modpack</option>
                    <option value="game">PC Game</option>
                    <option value="app">Desktop App</option>
                  </select>
                </Field>
                <Field label="Version">
                  <input
                    value={activePack.version}
                    onChange={(e) =>
                      updateDraft((m) => {
                        m.packs[editingPackIdx].version = e.target.value;
                      })
                    }
                    className="input-dark font-mono"
                  />
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Tagline">
                  <input
                    value={activePack.tagline}
                    onChange={(e) =>
                      updateDraft((m) => {
                        m.packs[editingPackIdx].tagline = e.target.value;
                      })
                    }
                    className="input-dark"
                  />
                </Field>
                <Field label="Accent Color">
                  <input
                    type="color"
                    value={activePack.accentColor}
                    onChange={(e) =>
                      updateDraft((m) => {
                        m.packs[editingPackIdx].accentColor = e.target.value;
                      })
                    }
                    className="h-9 w-full cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-black/35 p-1"
                  />
                </Field>
              </div>

              {/* Custom Artwork: Icon, Hero Image, Logo */}
              <div className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-black/20 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <ImageIcon className="h-4 w-4 text-[var(--brand-primary)]" />
                  <span>Custom Icon, Hero Image & Logo</span>
                </div>
                {(
                  [
                    ['iconUrl', 'App Icon URL'],
                    ['heroImageUrl', 'Hero Banner Image URL'],
                    ['logoUrl', 'Title Logo Image URL (optional)'],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field} className="flex items-center gap-2">
                    <input
                      value={activePack[field] || ''}
                      onChange={(e) =>
                        updateDraft((m) => {
                          m.packs[editingPackIdx][field] = e.target.value;
                        })
                      }
                      placeholder={label}
                      className="input-dark flex-1 font-mono"
                    />
                    <button
                      onClick={() => void uploadCustomImage(field)}
                      className="h-9 shrink-0 rounded-xl bg-white/10 px-3 text-xs text-white hover:bg-white/15"
                    >
                      Upload
                    </button>
                  </div>
                ))}
              </div>

              {/* Minecraft Version & Loader Downloader Overhaul */}
              {activePack.kind === 'minecraft' && activePack.minecraft && (
                <div className="space-y-3 rounded-2xl border border-[var(--brand-primary)]/25 bg-[var(--brand-primary)]/8 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      Minecraft Version, Loader & Runtime Installer
                    </span>
                    <button
                      disabled={installingMc}
                      onClick={() => void testDownloadMc()}
                      className="flex items-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-3 py-1.5 text-[11px] font-bold text-[#0A0B0F] disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>
                        {installingMc ? 'Downloading...' : 'Download MC + Loader'}
                      </span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Field label="MC Version">
                      <select
                        value={activePack.minecraft.mcVersion}
                        onChange={(e) =>
                          updateDraft((m) => {
                            const v = e.target.value;
                            m.packs[editingPackIdx].minecraft!.mcVersion = v;
                            m.packs[editingPackIdx].minecraft!.javaMajor =
                              v.startsWith('1.21') || v.startsWith('1.20.5') || v.startsWith('1.20.6')
                                ? 21
                                : 17;
                          })
                        }
                        className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[#141720] px-2 text-xs text-white"
                      >
                        {!mcVersions.includes(activePack.minecraft.mcVersion) && (
                          <option value={activePack.minecraft.mcVersion}>
                            {activePack.minecraft.mcVersion}
                          </option>
                        )}
                        {mcVersions.map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Loader">
                      <select
                        value={activePack.minecraft.loader}
                        onChange={(e) =>
                          updateDraft((m) => {
                            m.packs[editingPackIdx].minecraft!.loader = e.target.value as LoaderType;
                          })
                        }
                        className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[#141720] px-2 text-xs text-white"
                      >
                        <option value="forge">Forge</option>
                        <option value="neoforge">NeoForge</option>
                        <option value="fabric">Fabric</option>
                        <option value="quilt">Quilt</option>
                        <option value="vanilla">Vanilla</option>
                      </select>
                    </Field>
                    <Field label="Loader Version">
                      <select
                        value={activePack.minecraft.loaderVersion}
                        onChange={(e) =>
                          updateDraft((m) => {
                            m.packs[editingPackIdx].minecraft!.loaderVersion = e.target.value;
                          })
                        }
                        className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[#141720] px-2 text-xs text-white"
                      >
                        {activePack.minecraft.loaderVersion &&
                          !loaderVersions.includes(activePack.minecraft.loaderVersion) && (
                            <option value={activePack.minecraft.loaderVersion}>
                              {activePack.minecraft.loaderVersion}
                            </option>
                          )}
                        {loaderVersions.map((lv) => (
                          <option key={lv} value={lv}>
                            {lv}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Java Major">
                      <select
                        value={activePack.minecraft.javaMajor}
                        onChange={(e) =>
                          updateDraft((m) => {
                            m.packs[editingPackIdx].minecraft!.javaMajor = Number(e.target.value);
                          })
                        }
                        className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[#141720] px-2 text-xs text-white"
                      >
                        <option value={8}>Java 8</option>
                        <option value={17}>Java 17</option>
                        <option value={21}>Java 21</option>
                      </select>
                    </Field>
                  </div>
                </div>
              )}

              {/* Generic Game / App Executable Config */}
              {activePack.kind !== 'minecraft' && activePack.generic && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Executable Filename (.exe)">
                    <input
                      value={activePack.generic.executable}
                      onChange={(e) =>
                        updateDraft((m) => {
                          m.packs[editingPackIdx].generic!.executable = e.target.value;
                        })
                      }
                      className="input-dark font-mono"
                    />
                  </Field>
                  <Field label="Default Launch Args">
                    <input
                      value={(activePack.generic.args || []).join(' ')}
                      onChange={(e) =>
                        updateDraft((m) => {
                          m.packs[editingPackIdx].generic!.args = e.target.value
                            .split(/\s+/)
                            .filter(Boolean);
                        })
                      }
                      placeholder="--fullscreen"
                      className="input-dark font-mono"
                    />
                  </Field>
                </div>
              )}

              {/* Upload Asset Box */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  void stageAndHashFile();
                }}
                className={`flex flex-col items-center justify-center rounded-2xl border border-dashed p-5 text-center transition ${
                  dragOver
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)]/10'
                    : 'border-white/15 bg-black/25'
                }`}
              >
                <Upload className="h-5 w-5 text-[var(--brand-primary)]" />
                <p className="mt-1.5 text-xs text-white">
                  Upload mod JAR, installer EXE/MSI, or build ZIP
                </p>
                <button
                  onClick={() => void stageAndHashFile()}
                  className="mt-2.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/15"
                >
                  Choose file & compute SHA-256
                </button>
              </div>

              {activePack.files.length > 0 && (
                <div className="space-y-1.5">
                  {activePack.files.map((f, fi) => (
                    <div
                      key={f.path + fi}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2 text-xs"
                    >
                      <span className="truncate font-mono text-white">{f.path}</span>
                      <div className="flex shrink-0 items-center gap-3">
                        <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                          <input
                            type="checkbox"
                            checked={f.optional}
                            onChange={(e) =>
                              updateDraft((m) => {
                                m.packs[editingPackIdx].files[fi].optional = e.target.checked;
                              })
                            }
                            className="accent-[var(--brand-primary)]"
                          />
                          Optional
                        </label>
                        <button
                          onClick={() =>
                            updateDraft((m) => {
                              m.packs[editingPackIdx].files.splice(fi, 1);
                            })
                          }
                          className="text-[var(--text-muted)] hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Auto-Generated Changelog Diff & Rollback History */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="glass-panel rounded-2xl p-5">
            <h2 className="font-display text-sm font-semibold text-white">
              Auto-Generated Changelog Diff
            </h2>
            <pre className="mt-2.5 max-h-48 overflow-auto rounded-xl bg-black/40 p-3 font-mono text-[11px] text-zinc-300">
              {diffPreview}
            </pre>
            <input
              value={commitNote}
              onChange={(e) => setCommitNote(e.target.value)}
              placeholder="Optional publish note (recorded in version history)"
              className="mt-3 w-full rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="glass-panel rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[var(--brand-primary)]" />
              <h2 className="font-display text-sm font-semibold text-white">Rollback History</h2>
            </div>
            <div className="mt-3 space-y-2">
              {draft.history.slice(0, 6).map((h) => (
                <div
                  key={`${h.version}-${h.publishedAt}`}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.03] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-white">
                      v{h.version} · {h.channel}
                    </div>
                    <div className="truncate text-[11px] text-[var(--text-muted)]">
                      {h.publishedBy} — {h.summary}
                    </div>
                  </div>
                  <button
                    onClick={() => void rollbackTo(h.snapshotPath, h.version)}
                    className="flex shrink-0 items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-white hover:bg-white/10"
                  >
                    <RotateCcw className="h-3 w-3" /> Rollback
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .input-dark {
          width: 100%;
          height: 36px;
          border-radius: 12px;
          border: 1px solid rgba(255,255,255,0.08);
          background: rgba(0,0,0,0.35);
          padding: 0 12px;
          font-size: 12px;
          color: #F8FAFC;
        }
        .input-dark:focus {
          outline: none;
          border-color: var(--brand-primary);
        }
      `}</style>
    </div>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="block">
    <span className="mb-1 block text-[11px] text-[var(--text-muted)]">{label}</span>
    {children}
  </label>
);
