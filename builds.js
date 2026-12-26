// ============ DOWNLOAD CONFIG — EDIT HERE ============
// Live GitHub Release assets — bump `version` and update `url`/`file` after
// uploading a new build to https://github.com/dannysingh1013-ops/pixelforge/releases
// (`size` + `sha256` below are the offline fallback — the site auto-refreshes
// them from the GitHub Releases API via refreshChecksumsFromGitHub).
const PF_CONFIG = {
  version: '3.2.0',
  releasePending: false,
  downloads: [
    {
      id: 'windows', platform: 'Windows', icon: 'win', badge: '.exe', file: 'Pixelforge.Setup.3.2.0.exe',
      url: 'https://github.com/dannysingh1013-ops/pixelforge/releases/download/v3.2.0/Pixelforge.Setup.3.2.0.exe',
      size: '462 MiB', sha256: 'e4aa44c3579083e2f348d6ca18a41f4c1efb10230ca27e4b18ad3f65a308e328',
      desc: 'Native Windows installer with the full 3-column studio UI. Runs entirely offline.',
      req: ['Windows 10 or 11 (64-bit)', 'No admin rights required', 'Runs 100% locally'],
      cta: 'Download for Windows'
    },
    {
      id: 'macos-arm64', platform: 'macOS · Apple Silicon', icon: 'mac', badge: '.dmg', file: 'Pixelforge-3.2.0-arm64.dmg',
      url: 'https://github.com/dannysingh1013-ops/pixelforge/releases/download/v3.2.0/Pixelforge-3.2.0-arm64.dmg',
      size: '476 MiB', sha256: '12ed4dc1f42209f3960b81c899867e1b066c20629d7f313b5be93a91174c6f0d',
      desc: 'Built for Apple Silicon. Open the disk image and drag PixelForge into Applications.',
      req: ['macOS 12 (Monterey) or newer', 'Apple Silicon (M1 or newer) — native arm64', 'Unsigned build — see the note below to open it'],
      note: 'This preview is unsigned. macOS may block installation.',
      cta: 'Download for Apple Silicon'
    }
  ]
};
