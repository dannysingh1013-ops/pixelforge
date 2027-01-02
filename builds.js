// ============ DOWNLOAD CONFIG — EDIT HERE ============
// Live GitHub Release assets — bump `version` and update `url`/`file` after
// uploading a new build to https://github.com/dannysingh1013-ops/pixelforge/releases
// (`size` + `sha256` below are the offline fallback — the site auto-refreshes
// them from the GitHub Releases API via refreshChecksumsFromGitHub).
const PF_CONFIG = {
  version: '3.4.0',
  releaseTag: 'v3.4.0',
  releasePending: false,
  downloads: [
    {
      id: 'windows', platform: 'Windows', icon: 'win', badge: '.exe', file: 'Pixelforge.Setup.3.4.0.exe',
      url: 'https://github.com/dannysingh1013-ops/pixelforge/releases/download/v3.4.0/Pixelforge.Setup.3.4.0.exe',
      size: '522 MiB', sha256: 'd2007cee4ae44d095156f6b6434032adf7d82c4656ccf5d1cc6b88aa4cff14ae',
      desc: 'Native Windows installer with the full 3-column studio UI. Runs entirely offline.',
      req: ['Windows 10 or 11 (64-bit)', 'No admin rights required', 'Runs 100% locally'],
      note: 'This installer is unsigned. Windows SmartScreen may show a warning.',
      cta: 'Download for Windows'
    },
    {
      id: 'macos-arm64', platform: 'macOS · Apple Silicon', icon: 'mac', badge: '.dmg', file: 'PixelForge-3.4.0-arm64.dmg',
      url: 'https://github.com/dannysingh1013-ops/pixelforge/releases/download/v3.4.0/PixelForge-3.4.0-arm64.dmg',
      size: '505 MiB', sha256: '9da430beed3cede3cfd1968fbfbd082360477dbb8352765f966de7cb6aacc713',
      desc: 'Built for Apple Silicon. Open the disk image and drag PixelForge into Applications.',
      req: ['macOS 15 recommended', 'Apple Silicon (M1 or newer) — native arm64', 'Preview build for testing'],
      note: 'This preview has an ad hoc signature and is not notarized by Apple. macOS may block installation.',
      cta: 'Download Apple Silicon preview'
    }
  ]
};
