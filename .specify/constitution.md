# FatGoats Launcher — Constitution

## Non-Negotiable Principles
1. **Zero Hardcoded Secrets**: Never embed GitHub Personal Access Tokens, OAuth client secrets, or webhook signing secrets in shipped source code, manifests, or `.exe` binaries. Store admin GitHub tokens and Microsoft refresh tokens in Windows Credential Manager (`keyring`).
2. **Real Asset & Checksum Integrity**: Every downloaded modpack file and generic game asset MUST be verified against its SHA-256 digest before activation. Deprecated files removed from a manifest must be cleanly archived or deleted to prevent silent crashes.
3. **Isolated Instances & Safe Recovery**: Each modpack/game runs in its own isolated directory (`%APPDATA%/FatGoatsLauncher/instances/<id>`). Portable Java runtimes (8, 17, 21) live in `%APPDATA%/FatGoatsLauncher/runtimes/`.
4. **Honest Telemetry & No Fake Slop**: Server status, ping, RAM/disk specs, download speeds, and crash analysis must reflect real sockets, OS queries, and file parsing. Avoid fake placeholder metrics in live launcher flows.
5. **Brand-First Craft**: Visual identity derives directly from the FatGoats Studios golden-amber (`#F0A52B`) and cobalt (`#2B7CE9`) mascot on deep obsidian (`#0A0B0F`) glass surfaces with Space Grotesk + Plus Jakarta Sans + JetBrains Mono typography.
6. **Lean Native Footprint**: Tauri v2 (Rust) + React 19 + TypeScript + Tailwind CSS v4 delivers a ~10–15 MB Windows installer and near-zero background overhead during gameplay.
