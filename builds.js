// ============ DOWNLOAD CONFIG — EDIT HERE ============
// Live GitHub Release assets — bump `version` and update `url`/`file` after
// uploading a new build to https://github.com/dannysingh1013-ops/pixelforge/releases
// (`size` + `sha256` below are the offline fallback — the site auto-refreshes
// them from the GitHub Releases API via refreshChecksumsFromGitHub).
const PF_CONFIG = {
  version: '3.2.0',
  releaseTag: 'v3.2.0-r2',
  releasePending: false,
  downloads: [
    {
      id: 'windows', platform: 'Windows', icon: 'win', badge: '.exe', file: 'Pixelforge.Setup.3.2.0.exe',
      url: 'https://github.com/dannysingh1013-ops/pixelforge/releases/download/v3.2.0-r2/Pixelforge.Setup.3.2.0.exe',
      size: '462 MiB', sha256: 'cc344c3664853c9b57b01ff7e2416ac9fa1ac7a582fa235eaa60f2338635f9e2',
      desc: 'Native Windows installer with the full 3-column studio UI. Runs entirely offline.',
      req: ['Windows 10 or 11 (64-bit)', 'No admin rights required', 'Runs 100% locally'],
      cta: 'Download for Windows'
    },
    {
      id: 'macos-arm64', platform: 'macOS · Apple Silicon', icon: 'mac', badge: '.dmg', file: 'Pixelforge-3.2.0-arm64.dmg',
      url: 'https://github.com/dannysingh1013-ops/pixelforge/releases/download/v3.2.0-r2/Pixelforge-3.2.0-arm64.dmg',
      size: '476 MiB', sha256: 'ec2ec98a29123493cf9e0956268f7dfb066cdde9dde5ff36d9762e8543374d98',
      desc: 'Built for Apple Silicon. Open the disk image and drag PixelForge into Applications.',
      req: ['macOS 12 (Monterey) or newer', 'Apple Silicon (M1 or newer) — native arm64', 'Unsigned build — see the note below to open it'],
      note: 'This preview is unsigned. macOS may block installation.',
      cta: 'Download for Apple Silicon'
    }
  ]
};
