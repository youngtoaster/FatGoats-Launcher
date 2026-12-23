import type { LauncherManifest } from '../types/manifest';

export const DISCORD_URL = 'https://discord.gg/fUhVgUEU4Q';
export const REPO_SLUG = 'youngtoaster/FatGoats-Launcher';
export const RELEASES_URL = 'https://github.com/youngtoaster/FatGoats-Launcher/releases/latest';

export const FALLBACK_MANIFEST: LauncherManifest = {
  schemaVersion: 2,
  manifestVersion: '1.0.0',
  channel: 'stable',
  updatedAt: '2026-12-22T23:45:00Z',
  publishedBy: 'youngtoaster',
  launcher: {
    latestVersion: '1.0.0',
    minSupportedVersion: '1.0.0',
    releasesUrl: RELEASES_URL,
    discordUrl: DISCORD_URL,
    discordInviteCode: 'fUhVgUEU4Q',
    issuesUrl: `https://github.com/${REPO_SLUG}/issues/new`,
    discordWebhookUrl: '',
  },
  theme: {
    active: 'default',
    seasonalBanner: '',
  },
  maintenance: {
    enabled: false,
    message: '',
  },
  admins: [
    {
      githubUsername: 'youngtoaster',
      displayName: 'youngtoaster',
      role: 'owner',
    },
  ],
  broadcastAlert: null,
  news: [
    {
      id: 'news-tcg-18-1',
      title: 'FatGoats TCG v18.1.0 is live on Forge 1.20.1',
      summary:
        'Astral Vault lands with 31 new item icons, updated duel arena rules, 3D Relic Staff rendering, and PSA 5+ Card Protector Sleeves.',
      body: 'Version 18.1.0 introduces the updated Astral Vault network protocol. FatGoats Launcher automatically replaces older JAR versions so every player connects cleanly on first launch.\n\nHighlights:\n- Duel only with unlocked or carried cards (trades count immediately).\n- Expanded Duel Arena field reserves both scripted positions while spectators roam freely.\n- Right-click a Card Protector Sleeve to protect any raw card with a minimum grade of PSA 5.\n- Relic Staff renders its full 3D model in both hands.',
      date: '2026-12-22T23:32:58Z',
      category: 'patch-notes',
      packId: 'fatgoats-tcg',
      imageUrl: '/tcg-showcase.png',
      author: 'youngtoaster',
      pinned: true,
    },
    {
      id: 'news-launcher-v1',
      title: 'Welcome to FatGoats Launcher v1.0',
      summary:
        'One desktop hub for every FatGoats modpack, standalone game, live server check, crash helper, and tournament night.',
      body: 'No more manual Java installs or hunting for JAR files in Discord threads.\n\nEverything syncs by SHA-256 checksum straight from GitHub, backs up your old mods safely, and lets you opt into Beta builds per pack whenever you want to test upcoming features.',
      date: '2026-12-22T23:00:00Z',
      category: 'announcement',
      imageUrl: '/fatgoats-logo.png',
      author: 'youngtoaster',
    },
    {
      id: 'news-tournament-preview',
      title: 'Winter Duel Arena Open — Registration Open',
      summary:
        'Bring your best sleeved deck to the Grand Duel Arena Stadium for our weekend Swiss bracket.',
      body: 'Standard Astral Vault ruleset (FatGoats TCG v18.1.0+). Check the Events tab for live countdowns, bracket times, and Discord check-in instructions.',
      date: '2026-12-20T18:00:00Z',
      category: 'event',
      packId: 'fatgoats-tcg',
      countdownTo: '2026-12-27T20:00:00Z',
      author: 'youngtoaster',
    },
  ],
  events: [
    {
      id: 'evt-duel-open',
      title: 'Winter Duel Arena Open',
      description:
        'Best-of-three Swiss TCG duel tournament inside the Grand Duel Arena Stadium. Top 4 receive custom foil trophy slabs.',
      startAt: '2026-12-27T20:00:00Z',
      packId: 'fatgoats-tcg',
      rules: 'v18.1.0 client required. Bring up to 12 carried or vaulted cards. No banned mythics.',
      discordUrl: DISCORD_URL,
      kind: 'tournament',
    },
    {
      id: 'evt-community-night',
      title: 'Friday Pack Rip & Trade Night',
      description:
        'Group booster openings, PSA grading showcases, and player-to-player vault trades in voice chat.',
      startAt: '2026-12-25T23:00:00Z',
      packId: 'fatgoats-tcg',
      rules: 'Open lobby. All players welcome. Join Discord voice 10 minutes early.',
      discordUrl: DISCORD_URL,
      kind: 'community',
    },
    {
      id: 'evt-season-wipe',
      title: 'Season 4 Arena Ladder Reset',
      description:
        'Leaderboard points reset for the new competitive season. Player binders and vaulted cards are preserved.',
      startAt: '2027-01-03T19:00:00Z',
      packId: 'fatgoats-tcg',
      rules: 'Back up singleplayer saves before updating. Ladder snapshots archived on Discord.',
      discordUrl: DISCORD_URL,
      kind: 'wipe',
    },
  ],
  history: [
    {
      version: '1.0.0',
      publishedAt: '2026-12-22T23:45:00Z',
      publishedBy: 'youngtoaster',
      channel: 'stable',
      summary: 'Initial launcher catalog with FatGoats TCG v18.1.0 (Forge 1.20.1).',
      snapshotPath: 'manifests/history/v1.0.0.json',
    },
  ],
  packs: [
    {
      id: 'fatgoats-tcg',
      name: 'FatGoats TCG',
      tagline: '48 collectible 3D cards, holographic slabs, and live shrunk-down Duel Arena battles.',
      description:
        'The flagship FatGoats Studios Minecraft Forge 1.20.1 experience. Crack supernova booster packs, slab raw cards with fairy grading shows, wield the 3D Relic Staff, and step into the 25x14x21 Grand Duel Arena Stadium.',
      kind: 'minecraft',
      version: '18.1.0',
      githubRepo: 'youngtoaster/fatgoats-tcg-forge',
      accentColor: '#F0A52B',
      secondaryColor: '#2B7CE9',
      heroImageUrl: '/tcg-showcase.png',
      iconUrl: '/fatgoats-icon.png',
      sortOrder: 1,
      hidden: false,
      featured: true,
      supportsBeta: true,
      defaultLaunchMode: 'auto-join',
      maintenance: { enabled: false, message: '' },
      recommendedSpecs: {
        minRamMb: 4096,
        recommendedRamMb: 6144,
        diskSpaceMb: 2500,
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
      files: [
        {
          path: 'mods/fatgoats-1.20.1-18.1.0.jar',
          url: 'https://github.com/youngtoaster/fatgoats-tcg-forge/releases/download/v18.1.0/fatgoats-1.20.1-18.1.0.jar',
          sha256: 'a936085027246f5fb8d9e003383c583d21a3e59baf67dc13a5dc44d9a613b67a',
          size: 51356712,
          optional: false,
          kind: 'mod',
          description: 'FatGoats TCG core mod (Astral Vault v18.1.0)',
        },
      ],
      changelog:
        '### FatGoats TCG v18.1.0 (Astral Vault)\n- Added: 31 new Astral Vault item icons and Relic Staff 3D dual-hand rendering\n- Updated: Duel eligibility now requires unlocked or carried cards\n- Updated: Card Protector Sleeves guarantee PSA 5+ grading\n- Fixed: Expanded Duel Arena spectator collision boundaries',
    },
    {
      id: 'fatgoats-arena-fabric',
      name: 'FatGoats SMP (Fabric)',
      tagline: 'Lightweight survival multiplayer tuned for high FPS and proximity adventures.',
      description:
        'A clean Fabric 1.21.4 survival profile engineered for fast boots, crisp shaders, and zero bloat. Swap in optional performance and visual mods right from the launcher before hitting Play.',
      kind: 'minecraft',
      version: '1.2.0',
      accentColor: '#2B7CE9',
      secondaryColor: '#38BDF8',
      iconUrl: '/fatgoats-icon.png',
      sortOrder: 2,
      hidden: false,
      supportsBeta: true,
      defaultLaunchMode: 'main-menu',
      maintenance: { enabled: false, message: '' },
      recommendedSpecs: {
        minRamMb: 2048,
        recommendedRamMb: 4096,
        diskSpaceMb: 1500,
        cpuHint: 'Dual-core 2.6 GHz+',
      },
      minecraft: {
        mcVersion: '1.21.4',
        loader: 'fabric',
        loaderVersion: '0.16.10',
        javaMajor: 21,
        serverAddress: 'smp.fatgoats.xyz',
        serverPort: 25565,
      },
      files: [],
      changelog:
        '### FatGoats SMP v1.2.0\n- Prepared Fabric 1.21.4 + Java 21 isolated instance\n- Ready for Admin Studio mod drops',
    },
    {
      id: 'fatgoats-quest-client',
      name: 'FatGoats Quest (Desktop)',
      tagline: 'Standalone FatGoats Studios desktop title managed with delta SHA-256 updates.',
      description:
        'Generic executable slot demonstrating how FatGoats Launcher distributes, verifies, and launches non-Minecraft Windows builds alongside modpacks using the exact same manifest system.',
      kind: 'generic',
      version: '0.1.0',
      accentColor: '#10B981',
      secondaryColor: '#F0A52B',
      iconUrl: '/fatgoats-icon.png',
      sortOrder: 3,
      hidden: false,
      supportsBeta: false,
      defaultLaunchMode: 'main-menu',
      maintenance: {
        enabled: true,
        message: 'Closed playtest build uploading soon via Admin Studio.',
      },
      recommendedSpecs: {
        minRamMb: 2048,
        recommendedRamMb: 4096,
        diskSpaceMb: 800,
        cpuHint: 'Any x64 Windows PC',
      },
      generic: {
        executable: 'FatGoatsQuest.exe',
        args: [],
        archiveFormat: 'zip',
      },
      files: [],
      changelog:
        '### Initial Standalone Slot\n- Upload a zipped build or .exe inside Admin Studio to activate downloads.',
    },
  ],
};
