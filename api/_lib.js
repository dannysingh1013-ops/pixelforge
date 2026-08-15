// Shared helpers for the PixelForge auth + usage APIs (Vercel Functions).
// Secrets stay server-side: GOOGLE_CLIENT_ID (public by design) and DATABASE_URL
// (injected by the Neon Postgres integration).
// Usage records live in Postgres (`user_usage`), keyed by Google's stable `sub`.

const crypto = require('crypto');

const FREE_LIMIT = 5;
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const SESSION_COOKIE = 'pf_session';

let pool = null;
function getPool() {
  if (pool) return pool;
  if (!process.env.DATABASE_URL) return null;
  try {
    const { Pool } = require('pg');
    // Serverless-friendly: one pooled connection per function instance.
    // PG_POOL_MAX lets the self-test override the cap to prove real concurrency.
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: true }, // Neon presents valid certs — verify them
      max: Number(process.env.PG_POOL_MAX) || 1,
      idleTimeoutMillis: 0,
      connectionTimeoutMillis: 10000
    });
  } catch (e) {
    pool = null;
  }
  return pool;
}

// Google OAuth client IDs look like: <project-number>-<random>.apps.googleusercontent.com
// (project numbers are 10+ digits, the random segment is 10+ chars). Validating the
// FORMAT here means a misconfigured/placeholder value can never arm the gate with a
// client id Google would reject — the site stays dormant instead of showing a broken
// login popup.
const CLIENT_ID_RE = /^[0-9]{10,}-[A-Za-z0-9_-]{10,}\.apps\.googleusercontent\.com$/;
function validClientId(id) {
  return typeof id === 'string' && CLIENT_ID_RE.test(id.trim());
}

// Single source of truth for the client id — trimmed once so the format check,
// the served value, and the server-side `aud` comparison all see the same string.
// Without this, a trailing-whitespace env var could arm the gate yet fail every
// login (the aud claim never contains whitespace).
function getClientId() {
  return (process.env.GOOGLE_CLIENT_ID || '').trim() || null;
}

function isConfigured() {
  return validClientId(getClientId()) && !!getPool();
}

function parseCookies(req) {
  const out = {};
  if (!req || !req.headers) return out; // defensive: headers always exist on Vercel
  const header = req.headers.cookie;
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k) continue; // a part like "=valueless" has no cookie name — skip it
    const v = part.slice(i + 1).trim();
    try { out[k] = decodeURIComponent(v); } catch (e) { out[k] = v; }
  }
  return out;
}

function cookieOptions() {
  const secure = process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
  return [
    'Path=/',
    `Max-Age=${SESSION_TTL_SECONDS}`,
    'HttpOnly',
    'SameSite=Lax',
    secure ? 'Secure' : null
  ].filter(Boolean).join('; ');
}

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

// Verify a Google Identity Services ID token. The `aud` check ensures the token
// was minted for OUR client id (not some other app using the same library).
async function verifyGoogleIdToken(credential) {
  if (!credential || typeof credential !== 'string') return null;
  let data;
  try {
    const r = await fetch(
      'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential),
      { method: 'POST' }
    );
    if (!r.ok) return null;
    data = await r.json();
  } catch (e) {
    return null;
  }
  if (!data || data.aud !== getClientId() || !data.sub) return null;
  return {
    sub: String(data.sub),
    email: String(data.email || ''),
    emailVerified: data.email_verified === true || data.email_verified === 'true',
    name: String(data.name || ''),
    picture: String(data.picture || '')
  };
}

async function getSession(req) {
  const db = getPool();
  if (!db) return null;
  const sid = parseCookies(req)[SESSION_COOKIE];
  if (!sid) return null;
  // NOTE: DB errors intentionally PROPAGATE — handlers map them to 500
  // SERVER_ERROR. Returning null here would misreport an outage as a login
  // failure (401 AUTH_REQUIRED), which is worse.
  const r = await db.query(
    `SELECT sub, email, name, picture FROM sessions
     WHERE sid = $1 AND created_at > NOW() - ($2 || ' seconds')::interval`,
    [sid, String(SESSION_TTL_SECONDS)]
  );
  const row = r.rows[0];
  return row ? { sub: row.sub, email: row.email, name: row.name, picture: row.picture } : null;
}

async function createSession(user) {
  const db = getPool();
  if (!db) return null;
  const sid = crypto.randomUUID();
  try {
    await db.query(
      `INSERT INTO sessions (sid, sub, email, name, picture, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      [sid, user.sub, user.email, user.name, user.picture]
    );
    return sid;
  } catch (e) {
    return null;
  }
}

async function destroySession(req) {
  const db = getPool();
  if (!db) return;
  const sid = parseCookies(req)[SESSION_COOKIE];
  if (!sid) return;
  try { await db.query('DELETE FROM sessions WHERE sid = $1', [sid]); } catch (e) { /* ignore */ }
}

// One usage record per Google account, created lazily on first login.
async function ensureUser(user) {
  const db = getPool();
  if (!db) return;
  try {
    await db.query(
      `INSERT INTO user_usage (user_id, email, usage_count, created_at, updated_at)
       VALUES ($1, $2, 0, NOW(), NOW())
       ON CONFLICT (user_id)
       DO UPDATE SET email = EXCLUDED.email, updated_at = NOW()`,
      [user.sub, user.email || '']
    );
  } catch (e) { /* non-fatal; getUsage/consumeUse handle missing rows */ }
}

async function getUsage(sub) {
  const db = getPool();
  if (!db) return { count: 0, remaining: FREE_LIMIT, limit: FREE_LIMIT };
  // Errors propagate → handlers return 500 SERVER_ERROR (never a fake "0 used").
  const r = await db.query('SELECT usage_count FROM user_usage WHERE user_id = $1', [sub]);
  const count = r.rows[0] ? Number(r.rows[0].usage_count) : 0;
  return { count, remaining: Math.max(0, FREE_LIMIT - count), limit: FREE_LIMIT };
}

// ATOMIC: one single-statement upsert consumes a use. Postgres executes it as a
// unit, so two simultaneous requests can never push the count past FREE_LIMIT.
// Returns the NEW count, or -1 when the free limit is already reached.
async function consumeUse(sub) {
  const db = getPool();
  if (!db) return -1;
  // Single atomic statement: either the row updates (new count) or the
  // WHERE clause blocks it (limit reached → no row → -1).
  // Errors PROPAGATE → handlers return 500 SERVER_ERROR, so a transient DB
  // outage can never be misreported as "free limit reached".
  const r = await db.query(
    `INSERT INTO user_usage (user_id, usage_count, created_at, updated_at)
     VALUES ($1, 1, NOW(), NOW())
     ON CONFLICT (user_id)
     DO UPDATE SET usage_count = user_usage.usage_count + 1, updated_at = NOW()
     WHERE user_usage.usage_count < $2
     RETURNING usage_count`,
    [sub, FREE_LIMIT]
  );
  return r.rows[0] ? Number(r.rows[0].usage_count) : -1;
}

module.exports = {
  FREE_LIMIT,
  SESSION_COOKIE,
  cookieOptions,
  json,
  parseCookies,
  getPool,
  isConfigured,
  getClientId,
  validClientId,
  verifyGoogleIdToken,
  getSession,
  createSession,
  destroySession,
  ensureUser,
  getUsage,
  consumeUse
};
