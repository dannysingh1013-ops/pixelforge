// Shared helpers for the PixelForge auth + usage APIs (Vercel Functions).
// Secrets stay server-side: GOOGLE_CLIENT_ID (public by design),
// KV_REST_API_URL + KV_REST_API_TOKEN (injected by the Vercel KV integration).
// Usage records live in Vercel KV (Redis), keyed by Google's stable `sub`.

const crypto = require('crypto');

const FREE_LIMIT = 5;
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const SESSION_COOKIE = 'pf_session';

// Atomically consume one demo use. Returns the NEW count, or -1 when the limit
// is reached. Runs as a single atomic unit inside Redis, so two simultaneous
// requests can never push the count past FREE_LIMIT.
const CONSUME_LUA = [
  "local cur = tonumber(redis.call('GET', KEYS[1]) or '0')",
  `if cur >= ${FREE_LIMIT} then return -1 end`,
  "redis.call('INCR', KEYS[1])",
  'return cur + 1'
].join('\n');

let kvClient = null;
function getKv() {
  if (kvClient) return kvClient;
  if (!process.env.KV_REST_API_URL) return null;
  try {
    const { kv } = require('@vercel/kv');
    kvClient = kv;
  } catch (e) {
    kvClient = null;
  }
  return kvClient;
}

function isConfigured() {
  return !!process.env.GOOGLE_CLIENT_ID && !!getKv();
}

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie;
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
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
  if (!data || data.aud !== process.env.GOOGLE_CLIENT_ID || !data.sub) return null;
  return {
    sub: String(data.sub),
    email: String(data.email || ''),
    emailVerified: data.email_verified === true || data.email_verified === 'true',
    name: String(data.name || ''),
    picture: String(data.picture || '')
  };
}

async function getSession(req) {
  const db = getKv();
  if (!db) return null;
  const sid = parseCookies(req)[SESSION_COOKIE];
  if (!sid) return null;
  try {
    const user = await db.get('session:' + sid);
    return user && user.sub ? user : null;
  } catch (e) {
    return null;
  }
}

async function createSession(user) {
  const db = getKv();
  if (!db) return null;
  const sid = crypto.randomUUID();
  await db.set(
    'session:' + sid,
    { sub: user.sub, email: user.email, name: user.name, picture: user.picture },
    { ex: SESSION_TTL_SECONDS }
  );
  return sid;
}

async function destroySession(req) {
  const db = getKv();
  if (!db) return;
  const sid = parseCookies(req)[SESSION_COOKIE];
  if (sid) {
    try { await db.del('session:' + sid); } catch (e) { /* ignore */ }
  }
}

// One usage record per Google account, created lazily on first login.
async function ensureUser(user) {
  const db = getKv();
  if (!db) return;
  await db.setnx('usage:' + user.sub, 0);
  await db.hset('user:' + user.sub, {
    email: user.email || '',
    name: user.name || '',
    picture: user.picture || ''
  });
}

async function getUsage(sub) {
  const db = getKv();
  const count = Number((await db.get('usage:' + sub)) || 0);
  return { count, remaining: Math.max(0, FREE_LIMIT - count), limit: FREE_LIMIT };
}

// Atomic: returns the new count, or -1 when the free limit is already reached.
async function consumeUse(sub) {
  const db = getKv();
  const res = await db.eval(CONSUME_LUA, ['usage:' + sub], []);
  return Number(res);
}

module.exports = {
  FREE_LIMIT,
  SESSION_COOKIE,
  cookieOptions,
  json,
  parseCookies,
  getKv,
  isConfigured,
  verifyGoogleIdToken,
  getSession,
  createSession,
  destroySession,
  ensureUser,
  getUsage,
  consumeUse
};
