// Unit tests for api/_lib.js — the shared gate logic behind /api/session,
// /api/usage and /api/process. Runs WITHOUT a real database: the `pg` module
// is swapped for an in-memory fake via require.cache injection before _lib is
// loaded, so this suite is fast, deterministic, and CI-friendly.
//
// Usage: npm run test:lib   (or: node --test scripts/lib.test.js)

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

// ============ In-memory fake of the `pg` Pool ============
// Reproduces the exact semantics of the real SQL statements in _lib.js:
//  - consumeUse: a single-statement atomic upsert with a WHERE guard — the
//    read-modify-write below runs synchronously (single-threaded JS), which
//    mirrors Postgres's per-statement atomicity for the concurrency test.
//  - getUsage: SELECT of usage_count.
//  - ensureUser: INSERT ... ON CONFLICT that never resets the count.
class FakePool {
  constructor() { this.store = new Map(); } // sub -> usage_count
  async query(sql, params) {
    if (sql.includes('RETURNING usage_count')) {
      // consumeUse: INSERT ... ON CONFLICT DO UPDATE ... WHERE usage_count < $2
      const sub = params[0];
      const limit = params[1];
      const cur = this.store.get(sub) || 0;
      if (cur < limit) {
        const next = cur + 1;
        this.store.set(sub, next);
        return { rows: [{ usage_count: next }] };
      }
      return { rows: [] }; // WHERE guard blocked → consumeUse returns -1
    }
    if (sql.includes('SELECT usage_count FROM user_usage')) {
      const sub = params[0];
      const cur = this.store.get(sub) || 0;
      return { rows: cur > 0 ? [{ usage_count: cur }] : [] };
    }
    if (sql.includes('INSERT INTO user_usage')) {
      const sub = params[0];
      if (!this.store.has(sub)) this.store.set(sub, 0);
      return { rows: [] };
    }
    throw new Error('Unexpected SQL in fake pool: ' + sql.slice(0, 80));
  }
  async end() {}
}

// Swap `pg` before api/_lib is ever required. require.cache injection works
// because _lib.js lazily `require('pg')`s inside getPool().
const pgPath = require.resolve('pg');
require.cache[pgPath] = {
  id: pgPath,
  filename: pgPath,
  loaded: true,
  exports: { Pool: FakePool }
};

// Load _lib fresh per test so module-level state (cached pool) is isolated.
// IMPORTANT: _lib reads process.env LAZILY at call time (getClientId,
// isConfigured, cookieOptions, getPool), so the env override must stay in
// place for the whole test body. t.after() restores it afterward.
//
// The restore always targets the module-load snapshot (ORIG_ENV), never the
// live values captured mid-test — that keeps tests that call freshLib more
// than once in one body (e.g. getClientId) from leaking stale overrides.
const LIB_PATH = require.resolve('../api/_lib');
const ENV_KEYS = ['GOOGLE_CLIENT_ID', 'DATABASE_URL', 'NODE_ENV', 'VERCEL_ENV', 'PG_POOL_MAX'];
const ORIG_ENV = {};
for (const k of ENV_KEYS) ORIG_ENV[k] = process.env[k];

function freshLib(t, env) {
  delete require.cache[LIB_PATH];
  for (const k of ENV_KEYS) {
    if (env[k] === undefined) delete process.env[k];
    else process.env[k] = env[k];
  }
  t.after(() => {
    for (const k of ENV_KEYS) {
      if (ORIG_ENV[k] === undefined) delete process.env[k];
      else process.env[k] = ORIG_ENV[k];
    }
  });
  return require('../api/_lib');
}

const VALID_ID = '123456789012-abcdefghijklmnopqrstuvwxyz12.apps.googleusercontent.com';
const DB_URL = 'postgres://fake:fake@localhost/fake';

// ============ Client-id validation ============
test('validClientId: accepts well-formed Google client ids', (t) => {
  const { validClientId } = freshLib(t, {});
  assert.equal(validClientId(VALID_ID), true);
  // project numbers can exceed 10 digits; suffix can be longer than 10 chars
  assert.equal(validClientId('12345678901234567890-AbcDefGhIjKlMnOpQrStUvWxYz.apps.googleusercontent.com'), true);
  // surrounding whitespace is trimmed by the shared check
  assert.equal(validClientId('  ' + VALID_ID + '  '), true);
});

test('validClientId: rejects placeholders and shell strings', (t) => {
  const { validClientId } = freshLib(t, {});
  assert.equal(validClientId('REPLACE_ME'), false);
  assert.equal(validClientId('npx vercel --prod'), false);
  assert.equal(validClientId(''), false);
  assert.equal(validClientId(null), false);
  assert.equal(validClientId(42), false);
  assert.equal(validClientId(undefined), false);
});

test('validClientId: rejects malformed id shapes', (t) => {
  const { validClientId } = freshLib(t, {});
  // number segment too short
  assert.equal(validClientId('123-abc.apps.googleusercontent.com'), false);
  // suffix too short
  assert.equal(validClientId('1234567890-abc.apps.googleusercontent.com'), false);
  // wrong domain
  assert.equal(validClientId('1234567890-abcdefghij.apps.example.com'), false);
  // missing pieces
  assert.equal(validClientId('apps.googleusercontent.com'), false);
  assert.equal(validClientId('123456789012-.apps.googleusercontent.com'), false);
});

test('getClientId: trims once, returns null when unset', (t) => {
  const { getClientId } = freshLib(t, { GOOGLE_CLIENT_ID: '  ' + VALID_ID + '  ' });
  assert.equal(getClientId(), VALID_ID); // single source of truth, trimmed
  const unset = freshLib(t, { GOOGLE_CLIENT_ID: undefined }).getClientId;
  assert.equal(unset(), null);
  const blank = freshLib(t, { GOOGLE_CLIENT_ID: '   ' }).getClientId;
  assert.equal(blank(), null);
});

test('isConfigured: requires a valid client id AND a database pool', (t) => {
  const ok = freshLib(t, { GOOGLE_CLIENT_ID: VALID_ID, DATABASE_URL: DB_URL });
  assert.equal(ok.isConfigured(), true);

  const badId = freshLib(t, { GOOGLE_CLIENT_ID: 'REPLACE_ME', DATABASE_URL: DB_URL });
  assert.equal(badId.isConfigured(), false); // never arm the gate with a placeholder

  const noDb = freshLib(t, { GOOGLE_CLIENT_ID: VALID_ID, DATABASE_URL: undefined });
  assert.equal(noDb.isConfigured(), false); // no pool → dormant
});

// ============ Cookie parsing ============
test('parseCookies: empty or missing header', (t) => {
  const { parseCookies } = freshLib(t, {});
  assert.deepEqual(parseCookies({ headers: {} }), {});
  assert.deepEqual(parseCookies({ headers: { cookie: '' } }), {});
  assert.deepEqual(parseCookies({}), {});
});

test('parseCookies: single and multiple cookies', (t) => {
  const { parseCookies } = freshLib(t, {});
  assert.deepEqual(parseCookies({ headers: { cookie: 'pf_session=abc123' } }), { pf_session: 'abc123' });
  assert.deepEqual(
    parseCookies({ headers: { cookie: 'a=1; b=2; c=three' } }),
    { a: '1', b: '2', c: 'three' }
  );
  // name/value whitespace is trimmed
  assert.deepEqual(parseCookies({ headers: { cookie: ' a = x ; b = y ' } }), { a: 'x', b: 'y' });
});

test('parseCookies: URL-decodes values and tolerates malformed parts', (t) => {
  const { parseCookies } = freshLib(t, {});
  assert.deepEqual(
    parseCookies({ headers: { cookie: 'pf_session=abc%20def%2Bghi' } }),
    { pf_session: 'abc def+ghi' }
  );
  // a part without '=' is skipped, others survive
  assert.deepEqual(
    parseCookies({ headers: { cookie: 'broken; pf_session=ok; =valueless' } }),
    { pf_session: 'ok' }
  );
  // decode failure falls back to the raw value instead of throwing
  assert.deepEqual(parseCookies({ headers: { cookie: 'a=%E0%A4%A' } }), { a: '%E0%A4%A' });
});

// Split into two tests: each gets its own fresh `t`, so the env overrides for
// production and dev never overlap and t.after() always restores the true
// original values (no cross-contamination between the two cases).
test('cookieOptions: production sets Secure plus the standard flags', (t) => {
  const prod = freshLib(t, { NODE_ENV: 'production', VERCEL_ENV: 'production' });
  const prodOpts = prod.cookieOptions();
  assert.ok(prodOpts.includes('Secure'));
  for (const required of ['Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=']) {
    assert.ok(prodOpts.includes(required), 'missing ' + required + ' in: ' + prodOpts);
  }
});

test('cookieOptions: dev does not set Secure', (t) => {
  const dev = freshLib(t, { NODE_ENV: 'development', VERCEL_ENV: undefined });
  assert.ok(!dev.cookieOptions().includes('Secure'));
});

// ============ Atomic consumeUse ============
test('consumeUse: sequential 1..5 then -1 at the limit', async (t) => {
  const lib = freshLib(t, { DATABASE_URL: DB_URL });
  const sub = 'sub_seq_' + Date.now();
  const seq = [];
  for (let i = 0; i < 6; i++) seq.push(await lib.consumeUse(sub));
  assert.deepEqual(seq, [1, 2, 3, 4, 5, -1]);
  const usage = await lib.getUsage(sub);
  assert.deepEqual(usage, { count: 5, remaining: 0, limit: 5 });
});

test('consumeUse: 10 concurrent calls can never exceed the limit', async (t) => {
  const lib = freshLib(t, { DATABASE_URL: DB_URL });
  const sub = 'sub_race_' + Date.now();
  await lib.ensureUser({ sub, email: 'race@pixelforge.app' });
  const results = await Promise.all(Array.from({ length: 10 }, () => lib.consumeUse(sub)));
  const succeeded = results.filter(r => r !== -1);
  const finalUsage = await lib.getUsage(sub);
  assert.equal(succeeded.length, 5, 'exactly 5 concurrent consumes must succeed');
  assert.equal(finalUsage.count, 5, 'final count must be exactly the limit');
  assert.equal(finalUsage.remaining, 0);
});

test('consumeUse: distinct accounts are independent', async (t) => {
  const lib = freshLib(t, { DATABASE_URL: DB_URL });
  const a = 'sub_a_' + Date.now();
  const b = 'sub_b_' + Date.now();
  await lib.consumeUse(a);
  await lib.consumeUse(a);
  await lib.consumeUse(b);
  assert.equal((await lib.getUsage(a)).count, 2);
  assert.equal((await lib.getUsage(b)).count, 1);
  assert.equal((await lib.getUsage(a)).remaining, 3);
});

test('consumeUse: returns -1 without a pool instead of throwing', async (t) => {
  const lib = freshLib(t, { DATABASE_URL: undefined });
  assert.equal(await lib.consumeUse('sub_nodb'), -1);
});
