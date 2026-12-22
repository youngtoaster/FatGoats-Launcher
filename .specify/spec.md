# FatGoats Launcher — Functional Specification

## Repository & Endpoints
- **GitHub Repo**: `youngtoaster/FatGoats-Launcher`
- **Releases Feed**: `https://github.com/youngtoaster/FatGoats-Launcher/releases/latest`
- **Stable Manifest**: `https://raw.githubusercontent.com/youngtoaster/FatGoats-Launcher/main/manifest.json`
- **Beta Manifest**: `https://raw.githubusercontent.com/youngtoaster/FatGoats-Launcher/main/manifest-beta.json`
- **Discord Server**: `https://discord.gg/fUhVgUEU4Q`
- **Custom Protocol**: `fatgoats://launch/<pack-id>`

## Core Modules
1. **Visual Shell & Atmosphere**: Branded splash screen, frameless Windows titlebar, full-bleed animated hero showcase with per-pack accent shift, seasonal themes (`default`, `halloween`, `christmas`, `tournament`), toggleable UI micro-sounds, Live News & Patch Notes carousel, system tray hide/restore/close behavior, Discord RPC & prominent Join Discord links.
2. **Release, Updater & Protocol**: Automated GitHub Actions NSIS setup `.exe` + portable `.exe` release pipeline, in-app GitHub Releases updater with changelog & progress bar, and `fatgoats://` deep-link handler.
3. **Manifest Delta Sync & Downloader**: Stable/Beta channel switching per pack, SHA-256 delta comparisons, automatic old-file cleanup/archiving, pre-flight RAM & disk checks, animated progress bar (MB/s, ETA, current file, Pause/Resume, speed limiter), isolated instances, 1-click Verify/Repair.
4. **Minecraft Java & Generic Games**: Forge/NeoForge/Fabric/Quilt/Vanilla launch support, automatic portable Temurin JDK (8/17/21) provisioning, Microsoft OAuth device-code login with skin head display, smart RAM slider & Aikar/ZGC flags, cloud-synced `options.txt`/keybinds, optional mods & shaders/resource packs hub, Auto-Join vs. Main Menu override, Safe Mode, custom launch profiles & desktop shortcuts, generic `.exe`/zip titles, and local `.exe` library import.
5. **Community & Diagnostics**: Live Minecraft SLP server status with player hover list & MOTD, TCP latency/loss/port diagnostics, Event & Tournament calendar with live countdowns & reminders, local playtime tracker, screenshot & 1-click world backup manager, pre-launch `mods.toml`/`fabric.mod.json` conflict & dependency scanner, plain-English crash log reader/uploader, and feedback/bug report form (Discord webhook or GitHub Issues).
6. **Secure Role-Based Admin Studio**: Owner & Pack Editor tiers with Windows Credential Manager storage, drag-and-drop mod/asset staging with compression, live dry-run preview mode, auto-generated changelog diffs, rollback snapshots (`manifests/history/`), global/per-pack maintenance mode & broadcast alerts, and 1-click Publish to GitHub.
