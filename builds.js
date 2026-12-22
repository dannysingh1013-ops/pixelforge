// ============ DOWNLOAD CONFIG — EDIT HERE ============
// Live GitHub Release assets — bump `version` and update `url`/`file` after
// uploading a new build to https://github.com/dannysingh1013-ops/pixelforge/releases
// (`size` + `sha256` below are the offline fallback — the site auto-refreshes
// them from the GitHub Releases API via refreshChecksumsFromGitHub).
const PF_CONFIG = {
  version: '3.1.0',
  releasePending: true,
  downloads: [
    {
      id: 'windows', platform: 'Windows', icon: 'win', badge: '.exe', file: 'Pixelforge.Setup.3.1.0.exe',
      url: 'https://github.com/dannysingh1013-ops/pixelforge/releases/download/v3.1.0/Pixelforge.Setup.3.1.0.exe',
      size: '267 MiB', sha256: 'af1e8aa40778ab4b05c2fb42c1976f09e76dcf76b70e1bc9593e99dd1862bbcd',
      desc: 'Native Windows installer with the full 3-column studio UI. Runs entirely offline.',
      req: ['Windows 10 or 11 (64-bit)', 'No admin rights required', 'Runs 100% locally'],
      cta: 'Download for Windows'
    },
    {
      id: 'macos-arm64', platform: 'macOS · Apple Silicon', icon: 'mac', badge: '.dmg', file: 'Pixelforge-3.1.0-arm64.dmg',
      url: 'https://github.com/dannysingh1013-ops/pixelforge/releases/download/v3.1.0/Pixelforge-3.1.0-arm64.dmg',
      size: '529 MiB', sha256: '1db9cde5dc8ee8e566f654a25fbe5fdcbe8d27fc575c2d3d57d24e0f67ef9120',
      desc: 'Built for Apple Silicon. Open the disk image and drag PixelForge into Applications.',
      req: ['macOS 12 (Monterey) or newer', 'Apple Silicon (M1 or newer) — native arm64', 'Unsigned build — see the note below to open it'],
      note: 'This preview is unsigned. macOS may block installation.',
      cta: 'Download for Apple Silicon'
    }
  ]
};

// Keep advertised v3.1.0 until its installers are supplied. Never send users to
// the known missing release assets (including dynamically rendered demo CTAs).
document.addEventListener('click', event => {
  const link = event.target.closest?.('a[href]');
  if (PF_CONFIG.releasePending && link && PF_CONFIG.downloads.some(d => link.href === new URL(d.url, location.href).href)) {
    event.preventDefault();
    event.stopImmediatePropagation();
    alert('PixelForge v3.1.0 installers are awaiting release. Please check back soon or contact danielsinghnegi@gmail.com.');
  }
}, true);

if (['127.0.0.1', 'localhost'].includes(location.hostname)) {
  for (const item of PF_CONFIG.downloads) item.url = '/builds/' + item.file;
}
