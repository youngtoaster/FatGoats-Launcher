# FatGoats Launcher

Official Windows desktop client for **FatGoats Studios** modpacks and standalone PC games.

- **Repository:** https://github.com/youngtoaster/FatGoats-Launcher
- **Latest Releases:** https://github.com/youngtoaster/FatGoats-Launcher/releases/latest
- **Stable Manifest:** `https://raw.githubusercontent.com/youngtoaster/FatGoats-Launcher/main/manifest.json`
- **Beta Manifest:** `https://raw.githubusercontent.com/youngtoaster/FatGoats-Launcher/main/manifest-beta.json`
- **Official Discord:** https://discord.gg/fUhVgUEU4Q
- **Custom Protocol:** `fatgoats://launch/<pack-id>`

---

## Architecture Stack: Tauri v2 (Rust) + React 19 + TypeScript + Tailwind CSS v4

Why Tauri v2 over Electron?
- **Small footprint:** ~10–15 MB Windows NSIS setup installer instead of ~150+ MB.
- **Native performance:** Rust handles SHA-256 delta hashing, chunked streaming downloads with Pause/Resume & token-bucket bandwidth throttling, Windows Credential Manager storage, Minecraft SLP TCP server pings, network diagnostics, JAR `mods.toml`/`fabric.mod.json` conflict scanning, Discord IPC named pipes, and system tray lifecycle.
- **Zero bundled secrets:** Admin GitHub tokens and Microsoft OAuth refresh tokens live exclusively inside **Windows Credential Manager**.

---

## Project Structure

```text
fatgoats-launcher/
├── .github/workflows/release.yml   # Builds NSIS setup .exe + portable .exe & publishes Releases
├── .specify/                       # Spec-kit docs (constitution, spec, plan, tasks)
├── manifest.json                   # Live Stable catalog (real FatGoats TCG v18.1.0 SHA-256)
├── manifest-beta.json              # Live Beta / Testing catalog
├── manifests/history/              # Rollback snapshots
├── public/                         # Brand mascot icons & showcase artwork
├── src/                            # React 19 + TypeScript + Tailwind CSS v4 UI
│   ├── components/                 # Splash, TitleBar, Sidebar, Home, PackDetail, Admin Studio, Settings, Modals
│   ├── data/fallbackManifest.ts    # Offline-safe catalog mirror
│   ├── lib/                        # IPC bridge, audio micro-sounds, manifest diff, formatters
│   ├── store/useLauncherStore.ts   # Zustand global store (including dry-run preview mode)
│   └── types/manifest.ts           # Full TypeScript manifest schema
└── src-tauri/                      # Rust backend (16 modular services)
    └── src/
        ├── auth.rs                 # Microsoft OAuth Device Code -> XBL -> XSTS -> MC Services
        ├── commands.rs             # Tauri IPC handlers
        ├── conflicts.rs            # mods.toml / fabric.mod.json duplicate & dependency scanner
        ├── crash.rs                # Plain-English crash log parser
        ├── discord_rpc.rs          # Native Discord IPC Rich Presence
        ├── downloader.rs           # Streaming delta downloader (pause/resume/rate limit/archive)
        ├── github_sync.rs          # Two-way GitHub API sync, snapshots & webhook feedback
        ├── manifest.rs             # Remote fetch, SHA-256 delta planning & cleanup
        ├── minecraft.rs            # Portable Temurin JDK (8/17/21), multi-loader & Aikar/ZGC JVM flags
        ├── models.rs               # Serde data models
        ├── paths.rs                # Isolated instance & runtime folders
        ├── protocol.rs             # fatgoats:// Windows registry & deep-link parser
        ├── security.rs             # Windows Credential Manager (keyring)
        ├── server_ping.rs          # Native Minecraft SLP ping + 5-probe TCP diagnostics
        ├── system.rs               # RAM/CPU/disk specs, shortcuts, world backups
        └── updater.rs              # GitHub Releases API auto-updater
```

---

## Setup Instructions

### 1. Local Development
Requires **Node.js 20+**, **Rust stable**, and **WebView2** (pre-installed on Windows 10/11).
```powershell
npm install
npm run dev          # Fast UI preview
npm run tauri:dev    # Full Windows desktop client
```

### 2. Publishing Windows Releases (`.exe` Installer + Portable)
Push a semantic version tag to trigger `.github/workflows/release.yml`:
```powershell
git tag v1.0.0
git push origin v1.0.0
```
GitHub Actions compiles with `x86_64-pc-windows-msvc`, runs `npm run build` and `cargo test`, packages the **NSIS Setup Installer** (`FatGoats Launcher_1.0.0_x64-setup.exe`), and uploads both the setup installer and `FatGoats-Launcher-Portable.exe` to **GitHub Releases**.

### 3. Admin Studio Security (Zero Hardcoded Tokens)
1. Go to **GitHub → Settings → Developer settings → Fine-grained tokens**.
2. Create a token scoped **only** to `youngtoaster/FatGoats-Launcher` with **`Contents: Read and write`**.
3. Open **Admin Studio** inside the launcher and paste the token. It is validated against GitHub and stored exclusively in **Windows Credential Manager**.
4. Add additional **Pack Editors** inside `manifest.json` under `"admins"` (`role: "editor"`).

### 4. Microsoft OAuth Setup (Optional Azure App)
1. Register a public client app in **Microsoft Entra ID / Azure Portal** (Personal Microsoft accounts).
2. Enable **Allow public client flows** (Device Code flow).
3. Paste the **Application (client) ID** into **Settings → Microsoft OAuth Configuration** (never enter a client secret).

### 5. Discord Webhook for Bug Reports (Optional)
Create a webhook in your Discord server (`https://discord.gg/fUhVgUEU4Q`) and add its URL to `manifest.json` → `launcher.discordWebhookUrl`. When blank, the Feedback form gracefully opens a pre-filled **GitHub Issues** draft on `youngtoaster/FatGoats-Launcher`.

---

## Data Folders on Windows
- Isolated instances: `%APPDATA%\FatGoats\FatGoatsLauncher\instances\<pack-id>\`
- Archived deprecated mods: `%APPDATA%\FatGoats\FatGoatsLauncher\instances\<pack-id>\.fatgoats-archive\`
- Portable Java runtimes: `%APPDATA%\FatGoats\FatGoatsLauncher\runtimes\temurin-<major>\`
- Shared `options.txt` keybinds: `%APPDATA%\FatGoats\FatGoatsLauncher\cloud-settings\`
