# PixelForge — Deployment Guide

> ✅ **Live in production (Vercel):** https://pixelforge-gold.vercel.app  ·  login page: https://pixelforge-gold.vercel.app/login
> ✅ **Source (GitHub):** https://github.com/dannysingh1013-ops/pixelforge
>
> **Auto-deploy is enabled**: every `git push` to `main` triggers a production deploy on Vercel (project `pixelforge`). No manual `vercel deploy` needed for normal changes.

The website is a **static site** (`pixelforge.html` + `login.html`, vanilla HTML/CSS/JS — no build step, no framework). This makes it trivially deployable to any static host with automatic HTTPS.

## Run locally (dev server)
Both pages must be served from the same origin so the login → website redirect works.

```bash
npm start          # or: node server.js
# → Main site:  http://localhost:8080/
# → Login page: http://localhost:8080/login.html
```

The zero-dependency `server.js` serves the whole folder, maps `/` to `pixelforge.html`, and sets the right MIME types. Override the port with `PF_PORT=9090 npm start`.

## Quick deploy (recommended: Vercel)

### Option A — No code (easiest)
1. Go to https://vercel.com and sign in (free).
2. Click **Add New → Project**.
3. Import this folder (or drag-and-drop it at https://vercel.com/new/clone after connecting Git).
4. Vercel auto-detects a static project — **no build command needed**.
5. Deploy. You get `https://<project>.vercel.app` with HTTPS instantly.

### Option B — CLI (already done for this repo)
```bash
npx vercel login      # browser auth with your Vercel account
cd "/Users/danielsingh/Desktop/PIXEL FORGE"
npx vercel deploy --prod --yes
```

> Routing notes (vercel.json): `framework: null` + `outputDirectory: "."` force static hosting; the root rewrite goes to the **clean URL** `/pixelforge` (never `/pixelforge.html` — under `cleanUrls: true` that 404s), and `.vercelignore` keeps the 340 MB installers out of the upload.

## Alternatives
- **Netlify**: https://app.netlify.com/drop → drag the whole folder. `netlify.toml` is already included.
- **Cloudflare Pages**: Dashboard → Workers & Pages → Create → Direct Upload, or connect a Git repo.

## How the site is structured
- `pixelforge.html` — the entire site (CSS + JS inline).
- `pixelforge-icon.png` — logo, embedded into the HTML as base64 so nothing breaks offline.
- `vercel.json` / `netlify.toml` — host config (root rewrite + security headers).
- The installers (`Pixelforge Setup 1.0.0.exe`, `Pixelforge-1.0.0.dmg`) are **local only** — see below.

## Updating the download links (important)
Download links are **not hard-coded in HTML**. They live in one easy-to-find config object at the bottom of `pixelforge.html`:

```js
const PF_CONFIG = {
  version: '1.0.0',
  downloads: [
    { id: 'windows', url: 'https://...exe', size: '83 MB', sha256: '...' },
    { id: 'macos',   url: 'https://...dmg', size: '259 MB', sha256: '...' }
  ]
};
```

To publish a new version:
1. Upload the `.exe`/`.dmg` somewhere permanent, e.g.:
   - **GitHub Releases** (recommended): create a release `v1.0.0` and attach the files → URL is `https://github.com/<user>/<repo>/releases/download/v1.0.0/<file>`.
   - **Cloudflare R2 / S3**: upload, make the bucket public, get the object URL.
2. Replace the two `url` values with those links.
3. Update `version`, `size`, and `sha256` (run `shasum -a 256 <file>` on macOS, or `certutil -hashfile <file> SHA256` on Windows).
4. Redeploy (push to Git or `vercel --prod`). The cards + checksum panel update automatically.

> Note: the installers are 83 MB and 259 MB — too large to serve reliably from a free static host's origin. Hosting the binaries on GitHub Releases / R2 keeps the site fast and avoids platform limits.

## Custom domain
- Buy a domain (e.g. `pixelforge.app`).
- Vercel: Project → Settings → Domains → add it, then set the DNS A/ALIAS record Vercel shows you. HTTPS is automatic.
- Then update the `canonical` + Open Graph URLs in the `<head>` of `pixelforge.html`.

## Recommended next steps
- **Analytics**: add Plausible/Umami or Vercel Analytics.
- **SEO**: verify the site in Google Search Console and submit the sitemap.
- **Edge caching for binaries**: once files are on R2/S3, add a CDN (Cloudflare) in front of them.
