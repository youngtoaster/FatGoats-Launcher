# FatGoats Launcher — Technical Architecture Plan

## Stack
- **Shell & Native Engine**: Tauri v2 (Rust 1.99, `tokio`, `reqwest`, `sha2`, `zip`, `sysinfo`, `keyring`, `toml`, `serde`, `semver`)
- **Frontend**: React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4, Framer Motion, Zustand, Lucide React
- **Packaging & CI**: GitHub Actions `windows-latest` with `tauri-apps/tauri-action` producing NSIS setup installer (`.exe`) and standalone portable `.exe` attached to GitHub Releases.

## Data Flow
- `manifest.json` / `manifest-beta.json` are fetched from `raw.githubusercontent.com/youngtoaster/FatGoats-Launcher/main/` with ETag/fallback to cached disk copy and bundled fallback.
- Rust `commands.rs` exposes strongly typed async IPC commands for manifest sync, delta downloads, runtime install, launching, server ping, diagnostics, conflict scan, crash parsing, auth, Discord RPC, credential vault, GitHub publishing, and auto-updater.
- Frontend Zustand store maintains active pack, download queue state (fed by Tauri events), settings, local custom games, playtime stats, and Admin Studio draft state (enabling live dry-run preview before publishing).
