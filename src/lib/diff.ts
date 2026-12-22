import type { LauncherManifest } from '../types/manifest';

/**
 * Compares previous and draft manifests to generate clean Markdown patch notes automatically.
 */
export function buildChangelogDiff(oldManifest: LauncherManifest, nextManifest: LauncherManifest): string {
  const lines: string[] = [];
  const oldPacks = new Map(oldManifest.packs.map((p) => [p.id, p]));
  const nextPacks = new Map(nextManifest.packs.map((p) => [p.id, p]));

  if (oldManifest.theme.active !== nextManifest.theme.active) {
    lines.push(`- Theme switched: ${oldManifest.theme.active} -> ${nextManifest.theme.active}`);
  }
  if (oldManifest.maintenance.enabled !== nextManifest.maintenance.enabled) {
    lines.push(
      nextManifest.maintenance.enabled
        ? `- Global maintenance enabled: ${nextManifest.maintenance.message || 'Scheduled update'}`
        : '- Global maintenance ended'
    );
  }

  for (const [id, np] of nextPacks) {
    const op = oldPacks.get(id);
    if (!op) {
      lines.push(`- Added pack: ${np.name} (v${np.version})`);
      continue;
    }
    if (op.version !== np.version) {
      lines.push(`- Updated ${np.name}: v${op.version} -> v${np.version}`);
    }
    const oldFiles = new Map(op.files.map((f) => [f.path, f]));
    const nextFiles = new Map(np.files.map((f) => [f.path, f]));
    for (const [path, nf] of nextFiles) {
      const of = oldFiles.get(path);
      if (!of) {
        lines.push(`  - Added: ${path}${nf.optional ? ' (optional)' : ''}`);
      } else if (of.sha256 !== nf.sha256) {
        lines.push(`  - Updated: ${path}`);
      }
    }
    for (const path of oldFiles.keys()) {
      if (!nextFiles.has(path)) {
        lines.push(`  - Removed: ${path}`);
      }
    }
  }

  for (const [id, op] of oldPacks) {
    if (!nextPacks.has(id)) {
      lines.push(`- Removed pack: ${op.name}`);
    }
  }

  if (lines.length === 0) {
    return 'No manifest changes detected yet.';
  }
  return `### FatGoats Update v${nextManifest.manifestVersion}\n${lines.join('\n')}`;
}
