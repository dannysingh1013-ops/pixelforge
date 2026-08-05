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
