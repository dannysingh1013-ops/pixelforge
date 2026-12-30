// PixelForge — zero-dependency local dev server
// Usage: node server.js   (or: npm start)   →  http://localhost:8080
// Serves the whole project folder so pixelforge.html AND login.html work
// together — after logging in on /login.html the site redirects to
// pixelforge.html and it actually loads (no more "Not found").
//
// LOCAL DEMO GATE: this server also serves a lightweight in-memory copy of
// the Vercel Functions in api/ (/api/usage, /api/session, /api/process,
// /api/logout) so the Google-login gate + 5-image free limit behave in the
// local preview exactly like production. It accepts ANY credential string
// (development convenience — no real Google verification) and resets the
// demo account's usage count on restart.

const http = require('http');
const fs = require('fs');
const path = require('path');

const configPath = path.join(require('os').homedir(), '.config', 'pixelforge', '.env');
if (fs.existsSync(configPath)) process.loadEnvFile(configPath);
const ROOT = __dirname;
const HOST = process.env.PF_HOST || '127.0.0.1';
const PORT = Number(process.env.PF_PORT) || 8080;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.wasm': 'application/wasm',
};

// ============ LOCAL DEMO AUTH + USAGE GATE ============
// Mirrors api/_lib.js semantics with in-memory state (no Postgres, no Google).
const FREE_LIMIT = 5;
const SESSION_COOKIE = 'pf_session';
const DEMO_USER = { sub: 'demo-local-user', email: 'demo@localhost', name: 'Demo User', picture: '' };
const demoUsage = new Map(); // sub -> usage_count

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie;
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k) continue;
    const v = part.slice(i + 1).trim();
    try { out[k] = decodeURIComponent(v); } catch (e) { out[k] = v; }
  }
  return out;
}

function json(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

function demoUserFor(req) {
  const sid = parseCookies(req)[SESSION_COOKIE];
  return sid && sid.startsWith('demo_') ? DEMO_USER : null;
}

function usageFor(sub) {
  const count = demoUsage.get(sub) || 0;
  return { count, remaining: Math.max(0, FREE_LIMIT - count), limit: FREE_LIMIT };
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => { data += c; });
    req.on('end', () => resolve(data));
    req.on('error', () => resolve(''));
  });
}

async function handleApi(req, res, urlPath) {
  // GET /api/usage — auth state + remaining uses (+ googleClientId for the
  // real gate; null here → the frontend shows the demo sign-in button).
  if (urlPath === '/api/usage' && req.method === 'GET') {
    const user = demoUserFor(req);
    if (!user) return json(res, 200, { success: true, configured: true, authenticated: false, limit: FREE_LIMIT, googleClientId: null, localDemo: true });
    const usage = usageFor(user.sub);
    return json(res, 200, {
      success: true, configured: true, authenticated: true,
      user: { name: user.name, email: user.email, picture: user.picture },
      count: usage.count, remaining: usage.remaining, limit: usage.limit, googleClientId: null
    });
  }

  // POST /api/session — exchange a credential for a session cookie.
  // Demo mode: any non-empty credential signs in the demo user.
  if (urlPath === '/api/session' && req.method === 'POST') {
    const body = await readBody(req);
    let credential = '';
    try { credential = (JSON.parse(body || '{}').credential || '').toString(); } catch (e) { /* noop */ }
    if (!credential) {
      return json(res, 401, { success: false, code: 'AUTH_REQUIRED', message: 'We could not verify your sign-in. Please try again.' });
    }
    const usage = usageFor(DEMO_USER.sub);
    res.setHeader('Set-Cookie', SESSION_COOKIE + '=demo_' + DEMO_USER.sub + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000');
    return json(res, 200, {
      success: true,
      user: { name: DEMO_USER.name, email: DEMO_USER.email, picture: DEMO_USER.picture },
      count: usage.count, remaining: usage.remaining, limit: usage.limit
    });
  }

  // POST /api/process — atomic consume of one free use (in-memory: single
  // thread means the read-then-write below cannot interleave).
  if (urlPath === '/api/process' && req.method === 'POST') {
    const user = demoUserFor(req);
    if (!user) return json(res, 401, { success: false, code: 'AUTH_REQUIRED', message: 'Please log in to use the live demo.' });
    const count = demoUsage.get(user.sub) || 0;
    if (count >= FREE_LIMIT) {
      return json(res, 429, { success: false, code: 'FREE_LIMIT_REACHED', message: 'You have reached your free PixelForge demo limit.' });
    }
    const next = count + 1;
    demoUsage.set(user.sub, next);
    return json(res, 200, { success: true, count: next, remaining: Math.max(0, FREE_LIMIT - next), limit: FREE_LIMIT });
  }

  // POST /api/logout — destroy the demo session.
  if (urlPath === '/api/logout' && req.method === 'POST') {
    res.setHeader('Set-Cookie', SESSION_COOKIE + '=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
    return json(res, 200, { success: true });
  }

  json(res, 404, { success: false, code: 'NOT_FOUND' });
}

// Only serve the two local preview installers. Keep the transfer folder private.
const builds = new Map([
  ['/builds/Pixelforge.Setup.3.1.0.exe', 'Pixelforge Setup 3.1.0.exe'],
  ['/builds/Pixelforge-3.1.0-arm64.dmg', 'mac/Pixelforge-3.1.0-arm64.dmg'],
]);

const server = http.createServer(async (req, res) => {
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, `http://${req.headers.host || HOST}`).pathname);
  } catch {
    res.writeHead(400); return res.end('Bad request');
  }

  if (builds.has(urlPath) && ['127.0.0.1', 'localhost'].includes(HOST)) {
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405); return res.end();
    }
    const file = path.join(ROOT, '../01_LATEST_BUILD', builds.get(urlPath));
    return fs.stat(file, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404); return res.end('Local installer missing');
      }
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': stat.size,
        'Content-Disposition': 'attachment; filename="' + path.basename(urlPath) + '"',
      });
      if (req.method === 'HEAD') return res.end();
      const stream = fs.createReadStream(file);
      res.on('close', () => stream.destroy());
      stream.on('error', () => res.destroy()).pipe(res);
    });
  }

  if (urlPath === '/api/create-order' || urlPath === '/api/verify-payment') {
    req.localTestUser = demoUserFor(req);
    if (!req.localTestUser) return json(res, 401, {message:'Please sign in.'});
    try { req.body = JSON.parse(await readBody(req)); }
    catch { return json(res, 400, {message:'Invalid JSON.'}); }
    return require('./api/_checkout')[urlPath.endsWith('create-order') ? 'create' : 'verify'](req, res);
  }
  // Never connect the local development sign-in stub to real paid accounts.
  if (urlPath === '/api/contact' || urlPath === '/api/pixelpress') {
    return json(res, 200, {enabled:false});
  }
  if (urlPath === '/api/currency') return require('./api/currency')(req, res);
  if (urlPath.startsWith('/api/')) {
    return handleApi(req, res, urlPath).catch(() => json(res, 500, { success: false, code: 'SERVER_ERROR' }));
  }

  if (urlPath === '/' || urlPath === '') urlPath = '/pixelforge.html';
  if (urlPath === '/login') urlPath = '/login.html';
  if (urlPath === '/pricing') urlPath = '/pricing.html';
  if (/^\/compress\/?$/.test(urlPath)) urlPath = '/compress.html';

  if (/^\/(image-optimizer|desktop|studio|artshrink|ai-image-enhancer|ai-video-enhancer|ai-image-matting|support)\/?$/.test(urlPath)) {
    urlPath = urlPath.replace(/\/?$/, '/index.html');
  }

  const filePath = path.normalize(path.join(ROOT, urlPath));
  const rel = path.relative(ROOT, filePath);
  if (rel.split(path.sep).some(part => part.startsWith('.')) || rel.startsWith('..') || path.isAbsolute(rel)) { res.writeHead(403); return res.end('Forbidden'); }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found: ' + urlPath);
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'Content-Length': stats.size,
    };
    let range;
    if (headers['Content-Type'].startsWith('video/')) {
      headers['Accept-Ranges'] = 'bytes';
      if (req.headers.range) {
        const parts = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
        const start = parts?.[1] ? Number(parts[1]) : Math.max(0, stats.size - Number(parts?.[2]));
        const end = parts?.[1] && parts[2] ? Math.min(Number(parts[2]), stats.size - 1) : stats.size - 1;
        if (!parts || !Number.isSafeInteger(start) || start > end) {
          res.writeHead(416, { 'Content-Range': 'bytes */' + stats.size });
          return res.end();
        }
        range = { start, end };
        headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + stats.size;
        headers['Content-Length'] = end - start + 1;
      }
    }
    res.writeHead(range ? 206 : 200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(filePath, range).pipe(res);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`✅ PixelForge dev server running:`);
  console.log(`   Main site:  http://${HOST}:${PORT}/`);
  console.log(`   Login page: http://${HOST}:${PORT}/login`);
  console.log(`   Demo gate:  /api/usage · /api/session · /api/process · /api/logout (in-memory, 5 uses)`);
});
