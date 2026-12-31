// ============ DOWNLOAD CONFIG — EDIT HERE ============
// Live GitHub Release assets — bump `version` and update `url`/`file` after
// uploading a new build to https://github.com/dannysingh1013-ops/pixelforge/releases
// (`size` + `sha256` below are the offline fallback — the site auto-refreshes
// them from the GitHub Releases API via refreshChecksumsFromGitHub).
const PF_CONFIG = {
  version: '3.3.0',
  releaseTag: 'v3.3.0',
  releasePending: false,
  downloads: [
    {
      id: 'windows', platform: 'Windows', icon: 'win', badge: '.exe', file: 'Pixelforge.Setup.3.3.0.exe',
      url: 'https://github.com/dannysingh1013-ops/pixelforge/releases/download/v3.3.0/Pixelforge.Setup.3.3.0.exe',
      size: '465 MiB', sha256: '291e605cb7666d0baacdd39bfc18e5a91ac7ba6d1793432ea86f2266778164f3',
      desc: 'Native Windows installer with the full 3-column studio UI. Runs entirely offline.',
      req: ['Windows 10 or 11 (64-bit)', 'No admin rights required', 'Runs 100% locally'],
      cta: 'Download for Windows'
    },
    {
      id: 'macos-arm64', platform: 'macOS · Apple Silicon', icon: 'mac', badge: '.dmg', file: 'PixelForge-3.3.0-arm64.dmg',
      url: 'https://github.com/dannysingh1013-ops/pixelforge/releases/download/v3.3.0/PixelForge-3.3.0-arm64.dmg',
      size: '539 MiB', sha256: '3c151900940c8b83e2e25739cf8e1bd029aae4025d7e927c9f4f68a84b020110',
      desc: 'Built for Apple Silicon. Open the disk image and drag PixelForge into Applications.',
      req: ['macOS 15 recommended', 'Apple Silicon (M1 or newer) — native arm64', 'Preview build for testing'],
      note: 'This preview has an ad hoc signature and is not notarized by Apple. macOS may block installation.',
      cta: 'Download Apple Silicon preview'
    }
  ]
};
