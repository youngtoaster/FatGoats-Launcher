import React, { useEffect, useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  History,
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
  ManifestFile,
  PackEntry,
  ReleaseChannel,
  SeasonalTheme,
} from '../types/manifest';
import { useLauncherStore } from '../store/useLauncherStore';
import { launcherApi, pickLocalFile } from '../lib/tauri';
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
    setView,
    pushToast,
    loadManifest,
  } = useLauncherStore();

  const [tokenInput, setTokenInput] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [channel, setChannel] = useState<ReleaseChannel>('stable');
  const [editingPackIdx, setEditingPackIdx] = useState<number>(0);
  const [publishing, setPublishing] = useState(false);
  const [commitNote, setCommitNote] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const draft: LauncherManifest = draftManifest ?? structuredClone(manifest);
  const isOwner = adminSession?.role === 'owner';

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
  }, []);

  const updateDraft = (fn: (m: LauncherManifest) => void) => {
    const clone = structuredClone(draft);
    fn(clone);
    setDraftManifest(clone);
  };

  const login = async () => {
    if (!tokenInput.trim()) return;
    setLoggingIn(true);
    try {
      const session = await launcherApi.adminLogin(tokenInput.trim(), manifest);
      setAdminSession(session);
      setTokenInput('');
      if (session.authenticated) {
        pushToast(`Signed in as ${session.githubUsername}`, 'success', `Role: ${session.role}`);
      } else {
        pushToast('Read-only access', 'warning', 'This GitHub account is not listed as an Owner or Pack Editor.');
      }
    } catch (e) {
      pushToast('Admin sign-in failed', 'error', String(e));
    } finally {
      setLoggingIn(false);
    }
  };

  const logout = async () => {
    await launcherApi.adminLogout();
    setAdminSession(null);
    pushToast('Signed out', 'info', 'Admin token removed from Windows Credential Manager.');
  };

  const addPack = () => {
    const id = `pack-${Date.now().toString(36)}`;
    const newPack: PackEntry = {
      id,
      name: 'New Modpack',
      tagline: 'Describe this pack in one crisp sentence.',
      description: 'Full description shown on the pack overview tab.',
      kind: 'minecraft',
      version: '1.0.0',
      accentColor: '#F0A52B',
      secondaryColor: '#2B7CE9',
      iconUrl: '/fatgoats-icon.png',
      sortOrder: draft.packs.length + 1,
      hidden: false,
      supportsBeta: true,
      defaultLaunchMode: 'main-menu',
      maintenance: { enabled: false, message: '' },
      recommendedSpecs: {
        minRamMb: 4096,
        recommendedRamMb: 6144,
        diskSpaceMb: 2000,
        cpuHint: 'Quad-core 3.0 GHz+',
      },
      minecraft: {
        mcVersion: '1.20.1',
        loader: 'forge',
        loaderVersion: '47.3.0',
        javaMajor: 17,
        serverAddress: 'mc.fatgoats.xyz',
        serverPort: 25565,
      },
      files: [],
      changelog: '',
    };
    updateDraft((m) => {
      m.packs.push(newPack);
    });
    setEditingPackIdx(draft.packs.length);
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
    const selected = draft.packs[editingPackIdx];
    if (!selected) return;
    const localPath = await pickLocalFile([
      { name: 'Mods, Archives & Assets', extensions: ['jar', 'zip', 'exe', 'png', 'jpg', 'toml'] },
    ]);
    if (!localPath) return;

    try {
      const [hash, size] = await launcherApi.hashLocalFile(localPath);
      const name = localPath.split(/[\\/]/).pop() || 'file.bin';
      const isMod = name.endsWith('.jar');
      const isExe = name.endsWith('.exe');
      const isZip = name.endsWith('.zip');
      const repoRel = `packs/${selected.id}/${isMod ? 'mods/' : ''}${name}`;

      let url = `https://raw.githubusercontent.com/youngtoaster/FatGoats-Launcher/main/${repoRel}`;
      if (adminSession?.authenticated) {
        url = await launcherApi.adminUploadAsset(
          localPath,
          repoRel,
          `chore(assets): upload ${name} for ${selected.id}`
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

  const publish = async () => {
    if (!adminSession?.authenticated) {
      pushToast('Admin sign-in required', 'warning', 'Sign in with a GitHub Owner or Pack Editor token first.');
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
      await loadManifest(channel);
      pushToast('Published changes', 'success', msg);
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
      pushToast(`Loaded snapshot v${version}`, 'info', 'Review the diff and click Publish changes to roll back.');
    } catch (e) {
      pushToast('Could not fetch snapshot', 'error', String(e));
    }
  };

  const activePack = draft.packs[editingPackIdx];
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
                Two-way GitHub manifest editor with Dry-Run Preview, diff notes, and instant rollback.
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
              disabled={publishing || !adminSession?.authenticated}
              onClick={() => void publish()}
              className="rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-bold text-[#0A0B0F] transition hover:brightness-110 disabled:opacity-40"
            >
              {publishing ? 'Publishing...' : 'Publish Changes'}
            </button>
          </div>
        </div>

        {/* Secure Credential Manager Login */}
        {!adminSession?.authenticated ? (
          <div className="glass-panel rounded-2xl p-6">
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-5 w-5 text-[var(--brand-primary)]" />
              <div className="flex-1">
                <h2 className="font-display text-base font-semibold text-white">
                  Sign in with a GitHub Fine-Grained Token
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Tokens are never embedded in the `.exe`. Your token is verified against GitHub and saved exclusively inside **Windows Credential Manager** (requires `contents: write` on `youngtoaster/FatGoats-Launcher`).
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <input
                    type="password"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="github_pat_..."
                    className="min-w-[260px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-black/40 px-3.5 py-2 font-mono text-xs text-white focus:border-[var(--brand-primary)] focus:outline-none"
                  />
                  <button
                    disabled={loggingIn || !tokenInput.trim()}
                    onClick={() => void login()}
                    className="rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-[#0A0B0F] disabled:opacity-50"
                  >
                    {loggingIn ? 'Verifying...' : 'Sign in securely'}
                  </button>
                </div>
                <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                  You can still edit drafts and use **Preview changes** locally before signing in.
                </p>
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
                <div className="text-sm font-medium text-white">{adminSession.githubUsername}</div>
                <div className="text-[11px] capitalize text-[var(--brand-primary)]">
                  {adminSession.role === 'owner' ? 'Owner (Full Access)' : 'Pack Editor'}
                </div>
              </div>
            </div>
            <button
              onClick={() => void logout()}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        )}

        {/* Global Controls: Theme, Version & Maintenance */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="glass-panel rounded-2xl p-4">
            <label className="text-xs text-[var(--text-muted)]">Seasonal Theme {!isOwner && '(Owner)'}</label>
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

        {/* Pack List & Editor */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="glass-panel space-y-2 rounded-2xl p-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-white">Packs & Games</h2>
              <button
                onClick={addPack}
                className="flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs text-white hover:bg-white/15"
              >
                <Plus className="h-3 w-3" /> Add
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
                  <div className="text-[11px] text-[var(--text-muted)]">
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
                    title={p.hidden ? 'Show pack' : 'Hide pack'}
                  >
                    {p.hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {activePack && (
            <div className="glass-panel space-y-4 rounded-2xl p-5 lg:col-span-2">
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
                  <Trash2 className="h-3.5 w-3.5" /> Remove pack
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                <Field label="Default Launch Mode">
                  <select
                    value={activePack.defaultLaunchMode}
                    onChange={(e) =>
                      updateDraft((m) => {
                        m.packs[editingPackIdx].defaultLaunchMode = e.target.value as 'auto-join' | 'main-menu';
                      })
                    }
                    className="h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[#141720] px-3 text-xs text-white"
                  >
                    <option value="auto-join">Auto-Join Server</option>
                    <option value="main-menu">Main Menu</option>
                  </select>
                </Field>
              </div>

              {activePack.kind === 'minecraft' && activePack.minecraft && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Field label="MC Version">
                    <input
                      value={activePack.minecraft.mcVersion}
                      onChange={(e) =>
                        updateDraft((m) => {
                          m.packs[editingPackIdx].minecraft!.mcVersion = e.target.value;
                        })
                      }
                      className="input-dark font-mono"
                    />
                  </Field>
                  <Field label="Loader">
                    <select
                      value={activePack.minecraft.loader}
                      onChange={(e) =>
                        updateDraft((m) => {
                          m.packs[editingPackIdx].minecraft!.loader = e.target.value as PackEntry['minecraft'] extends infer T
                            ? T extends { loader: infer L }
                              ? L
                              : never
                            : never;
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
                  <Field label="Loader Ver.">
                    <input
                      value={activePack.minecraft.loaderVersion}
                      onChange={(e) =>
                        updateDraft((m) => {
                          m.packs[editingPackIdx].minecraft!.loaderVersion = e.target.value;
                        })
                      }
                      className="input-dark font-mono"
                    />
                  </Field>
                  <Field label="Server IP">
                    <input
                      value={activePack.minecraft.serverAddress}
                      onChange={(e) =>
                        updateDraft((m) => {
                          m.packs[editingPackIdx].minecraft!.serverAddress = e.target.value;
                        })
                      }
                      className="input-dark font-mono"
                    />
                  </Field>
                </div>
              )}

              {/* Drag-and-Drop / Upload Asset Box */}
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
                  Upload mod `.jar`, shader, config, or game `.zip`/`.exe`
                </p>
                <button
                  onClick={() => void stageAndHashFile()}
                  className="mt-2.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/15"
                >
                  Choose file & compute SHA-256
                </button>
              </div>

              {/* Files table with Optional toggle */}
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
              <h2 className="font-display text-sm font-semibold text-white">
                Rollback History
              </h2>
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
