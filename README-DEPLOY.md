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

## Updating the download links (automated — recommended)
Download links are **not hard-coded in HTML**. They live in one easy-to-find config object at the bottom of `pixelforge.html`:

```js
const PF_CONFIG = {
  version: '1.0.0',
  downloads: [
    { id: 'windows', file: 'Pixelforge.Setup.1.0.0.exe', url: 'https://github.com/<user>/<repo>/releases/download/v1.0.0/...exe' },
    { id: 'macos',   file: 'Pixelforge-1.0.0.dmg',       url: 'https://github.com/<user>/<repo>/releases/download/v1.0.0/...dmg' }
  ]
};
```

**New versions now go through the GitHub Actions release workflow (`.github/workflows/release.yml`).** It creates/updates the GitHub Release and attaches the installers. There are two ways to feed it the binaries:

**Option A — manual run with URLs (recommended for large binaries like the 273 MB Apple Silicon .dmg).** GitHub rejects commits with files > 100 MB, so large installers can't live in the repo. Instead:
1. Upload the freshly built `.exe`/`.dmg` anywhere with a public URL (Cloudflare R2, S3, or a temporary GitHub gist/release).
2. GitHub → Actions → **Release installers** → **Run workflow** → enter the tag (`v1.0.1`) and both direct URLs.
3. The workflow downloads them, generates `SHA256SUMS.txt`, creates the release, and attaches everything.

**Option B — committed `dist/` files + tag push (small builds < 100 MB).**
1. Copy small installers into `dist/` with canonical names (`dist/Pixelforge.Setup.<v>.exe`, `dist/Pixelforge-<v>.dmg`) — `.gitignore` allows them there.
2. Commit/push, then `git tag v1.0.1 && git push origin v1.0.1`.
3. The workflow creates the release, attaches the assets + `SHA256SUMS.txt`, and prints the URLs.

Either way, finish with:
4. Update `version` and the two `url`/`file` values in `PF_CONFIG` (line ~1264). The **`size` and `sha256` fields are now auto-refreshed from the GitHub Releases API** — you no longer edit them manually.
5. Push the site change — the cards, sizes, and checksum panel all update automatically.

### Manual fallback (no tag / R2 / S3)
1. Upload the `.exe`/`.dmg` somewhere permanent: **GitHub Releases** (create the release + attach → URL `https://github.com/<user>/<repo>/releases/download/v1.0.0/<file>`) or a **Cloudflare R2 / S3** public bucket.
2. Replace the two `url` values with those links.
3. Update `version` and `file` (run `shasum -a 256 <file>` on macOS, or `certutil -hashfile <file> SHA256` on Windows, only if you want a manual `sha256` fallback).
4. Redeploy (push to Git or `vercel --prod`).

> Note: the installers are 83 MB and 259 MB — too large to serve reliably from a free static host's origin. Hosting the binaries on GitHub Releases keeps the site fast and avoids platform limits. They stay out of the Vercel upload via `.vercelignore`.

## Google login + free-demo limit (5 images per account)

The site is now **static + serverless** (Vercel Functions in `api/`). The "Try It" live demo is gated behind Google login and a **server-side limit of 5 image optimizations per Google account** — enforced atomically in Neon Postgres (single-statement `INSERT … ON CONFLICT … WHERE usage_count < 5` upsert), so clearing browser storage, incognito, or firing 10 simultaneous requests cannot reset or exceed the cap. Until the env vars below are set, the APIs report `configured:false` and the site behaves exactly as before (no gate).

### Required environment variables (Vercel → project → Settings → Environment Variables)

| Variable | Where to get it | Secret? |
|---|---|---|
| `GOOGLE_CLIENT_ID` | Google Cloud Console → APIs & Services → Credentials → OAuth client ID (Web application) | No (public by design) |
| `DATABASE_URL` | Vercel Storage → connect your **Neon Postgres** store → injected automatically (plus `PGHOST`, `PGUSER`, `PGPASSWORD`, `POSTGRES_URL`, …) | Yes |

> ℹ️ The usage backend was migrated from Vercel KV to **Neon Postgres** (the account's existing store). Tables are created by the migration script — see below. No KV store is needed.

### 1. Google OAuth client
1. https://console.cloud.google.com/apis/credentials → **Create Credentials → OAuth client ID** → Application type: **Web application**.
2. Authorized JavaScript origins:
   - `https://pixelforge-gold.vercel.app` (production)
   - `http://localhost:8080` (local testing)
3. Copy the **Client ID** (starts with `xxxx.apps.googleusercontent.com`) into `GOOGLE_CLIENT_ID`. No client secret is needed — sign-in uses Google Identity Services with server-side token verification.

### 2. Neon Postgres store
Vercel dashboard → **Storage → Create Database → Neon Postgres** (free tier). After creation, click **Connect to Project** → `pixelforge`. Vercel injects `DATABASE_URL` + friends automatically (Production + Preview + Development).

Create the tables (idempotent migration):
```bash
npx vercel env pull .env.local --yes --environment=development   # fetch DATABASE_URL locally
npm run db:init                                                    # creates user_usage + sessions
```

### 3. Set the vars & verify
```bash
npx vercel env add GOOGLE_CLIENT_ID production   # paste your client id
```
Then push any commit (or `npx vercel --prod`) and test: visit the site, click **Try it live** → Login Required popup → Continue with Google → demo opens with `5 of 5 free demo uses left`. After 5 processed images the **Free Demo Limit Reached** popup shows Mac/Windows download buttons and auto-scrolls to the download section.

### Local development with functions
```bash
npx vercel dev   # serves the static site + api/*.js together on :3000
```
`node server.js` still works for the plain static site, but it does not run the `api/` functions — use `vercel dev` for the full flow.

### Backend self-test (against the real DB)
```bash
npx vercel env pull .env.local --yes --environment=development
node scripts/selftest.js
# → sequential 1,2,3,4,5,-1 · 10 concurrent → exactly 5 succeed · session round-trip · ALL PASS
```

### How the gate works (files)
- `api/_lib.js` — shared helpers: ID-token verification (`aud` must match `GOOGLE_CLIENT_ID`), Postgres session storage (30-day httpOnly cookie `pf_session`), atomic usage consume (single upsert statement).
- `api/session.js` (POST) — exchange Google ID token for a server session + usage record (`user_usage.user_id` keyed by Google's stable `sub`).
- `api/usage.js` (GET) — auth state + remaining uses + public client id.
- `api/process.js` (POST) — **the authoritative gate**: verifies the session, then atomically consumes one use; returns `AUTH_REQUIRED` / `FREE_LIMIT_REACHED` / `{success, remaining}` (DB errors surface as `SERVER_ERROR`, never as a false limit).
- `api/logout.js` (POST) — destroys the server session.
- `scripts/init-db.js` — creates `user_usage` + `sessions` (idempotent; the Neon template's `session` table is untouched).
- `scripts/selftest.js` — race/atomicity/session tests against the real database.
- `pixelforge.html` — GIS script, Try It gate, login-required popup, limit popup (reuses the existing glass-modal design), usage pill, and Google-only sign-in enforcement.

## Custom domain
- Buy a domain (e.g. `pixelforge.app`).
- Vercel: Project → Settings → Domains → add it, then set the DNS A/ALIAS record Vercel shows you. HTTPS is automatic.
- Then update the `canonical` + Open Graph URLs in the `<head>` of `pixelforge.html`.

## Recommended next steps
- **Analytics**: add Plausible/Umami or Vercel Analytics.
- **SEO**: verify the site in Google Search Console and submit the sitemap.
- **Edge caching for binaries**: once files are on R2/S3, add a CDN (Cloudflare) in front of them.

## Building the desktop app from source (the real fix)

The desktop app source now lives in **`desktop/`** in this repo — an Electron 33
app (`main.js`, `preload.js`, `png-optimizer.js`, `index.html`) with an
`electron-builder` config for macOS + Windows. v1.0.2 ships as a **universal
macOS DMG** (one binary with both `x86_64` and `arm64` slices — no Rosetta
needed) plus a Windows NSIS installer.

### Why earlier builds crashed

The `v1.0.0`/`v1.0.1` DMGs shipped an x64-only app whose `node_modules` only
contained the **arm64** sharp prebuilds. On any x64 runtime sharp throws
`Could not load the "sharp" module using the darwin-x64 runtime` and the app
dies at startup. Building from source with **both** `@img` prebuilds installed
fixes it permanently.

### Build the macOS universal DMG (on a Mac)

```bash
cd desktop
npm install
# IMPORTANT: install BOTH arch prebuilts so the universal build has them:
npm install --os=darwin --cpu=arm64 @img/sharp-darwin-arm64@0.35.3 @img/sharp-libvips-darwin-arm64@1.3.2 --save-optional
npm install --os=darwin --cpu=x64    @img/sharp-darwin-x64@0.35.3    @img/sharp-libvips-darwin-x64@1.3.2    --save-optional
ls node_modules/@img/   # must list sharp-darwin-arm64 AND sharp-darwin-x64 (+libvips pairs)

export CSC_IDENTITY_AUTO_DISCOVERY=false   # unsigned build
npx electron-builder --mac --universal      # → dist/Pixelforge-<v>-universal.dmg
```

Two build-config settings in `desktop/package.json` are load-bearing:
- `build.asarUnpack: ["**/node_modules/@img/**"]` — sharp's `.node` binaries
  must live outside the asar (Electron only redirects reads to paths marked
  unpacked in the asar header).
- `build.mac.x64ArchFiles: "**/node_modules/@img/**"` — `@electron/universal`
  refuses to merge files that are byte-identical in both arch trees unless they
  match this glob; without it the universal merge fails.

### Build the Windows installer (needs a Windows machine or CI)

NSIS + `rcedit` need wine on macOS, so Windows builds run on a native Windows
runner. The workflow `.github/workflows/build-windows-installer.yml` does it
from the `desktop/` source:

```bash
# GitHub → Actions → Build Windows installer → Run workflow → tag (e.g. v1.0.2)
# → builds desktop/dist/Pixelforge.Setup.<v>.exe and attaches it to the release
```

### Verify before shipping (both arches must pass)

```bash
hdiutil attach dist/Pixelforge-<v>-universal.dmg
file "/Volumes/Pixelforge/Pixelforge.app/Contents/MacOS/Pixelforge"
# → "Mach-O universal binary with 2 architectures: [x86_64] [arm64]"
npx @electron/asar extract "…/Pixelforge.app/Contents/Resources/app.asar" /tmp/app
cp -R "…/app.asar.unpacked"/* /tmp/app/
arch -x86_64 node -e "require('/tmp/app/node_modules/sharp')…"   # must resize OK
node -e "require('/tmp/app/node_modules/sharp')…"                # arm64 must also resize OK
```

### Checksum note

Every rebuilt installer has a new size and SHA-256. After attaching assets to
the GitHub release, update `size` / `sha256` in `PF_CONFIG` in `pixelforge.html`
(or let the GitHub-API digest auto-refresh) — otherwise the daily
`verify-release-assets.yml` integrity check will open a failure issue. Filenames
must match the canonical `<product>-<version>.<ext>` convention.
