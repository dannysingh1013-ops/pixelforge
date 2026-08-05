// PixelForge backend self-test — runs against the REAL Neon database.
// Verifies the server-side 5-image cap is atomic and race-proof, and that
// sessions round-trip. Uses throwaway test users (sub_selftest_*) and cleans up.
// Usage: node scripts/selftest.js   (requires .env.local with DATABASE_URL)
const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '..', '.env.local');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m || m[1] in process.env) continue;
    let v = m[2];
    if (v.length >= 2 && v[0] === '"' && v[v.length - 1] === '"') v = v.slice(1, -1);
    process.env[m[1]] = v;
  }
}
// Must match the CLIENT_ID_RE format guard in api/_lib.js (10+ digit number,
// 10+ char suffix) so isConfigured() returns true during the self-test.
process.env.GOOGLE_CLIENT_ID = '123456789012-abcdefghijklmnopqrstuvwxyz12.apps.googleusercontent.com';
// Real concurrency: let the lib pool open up to 10 connections so the race
// test genuinely interleaves requests (production keeps max:1).
process.env.PG_POOL_MAX = '10';

const lib = require('../api/_lib');
const { Pool } = require('pg');

async function main() {
  console.log('configured:', lib.isConfigured());
  if (!lib.isConfigured()) throw new Error('DB not reachable — check DATABASE_URL');

  const SUB = 'sub_selftest_' + Date.now();
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: true } // proves cert verification works in prod config
  });

  // --- 0. Guard regression: the CLIENT_ID format check must reject the two
  // values that armed the gate with a broken id (placeholder + shell command). ---
  const { validClientId } = lib;
  if (typeof validClientId !== 'function') throw new Error('validClientId not exported');
  const guardRejects =
    !validClientId('1234567890-abc.apps.googleusercontent.com') &&
    !validClientId('npx vercel --prod') &&
    !validClientId('REPLACE_ME') &&
    validClientId('123456789012-abcdefghijklmnopqrstuvwxyz12.apps.googleusercontent.com');
  console.log(guardRejects ? 'PASS guard rejects placeholders & shell strings' : 'FAIL guard regression');

  // --- 1. Sequential: 1..5 then -1 ---
  await lib.ensureUser({ sub: SUB, email: 'selftest@pixelforge.app' });
  const seq = [];
  for (let i = 0; i < 6; i++) seq.push(await lib.consumeUse(SUB));
  console.log('sequential consumes:', seq.join(','));
  const seqOk = seq.join(',') === '1,2,3,4,5,-1';
  console.log(seqOk ? 'PASS sequential 1..5 then -1' : 'FAIL sequential');

  // --- 2. RACE: reset to 0, then fire 10 concurrent consumes → max 5 ---
  await pool.query('UPDATE user_usage SET usage_count = 0 WHERE user_id = $1', [SUB]);
  const results = await Promise.all(Array.from({ length: 10 }, () => lib.consumeUse(SUB)));
  const succeeded = results.filter(r => r !== -1).length;
  const finalCount = (await lib.getUsage(SUB)).count;
  console.log('race: 10 concurrent → succeeded=', succeeded, 'finalCount=', finalCount);
  const raceOk = succeeded === 5 && finalCount === 5;
  console.log(raceOk ? 'PASS race: exactly 5 succeeded, count=5' : 'FAIL race');

  // --- 3. Session round-trip ---
  await pool.query('DELETE FROM sessions WHERE sub = $1', [SUB]);
  const sid = await lib.createSession({ sub: SUB, email: 'selftest@pixelforge.app', name: 'T', picture: '' });
  const fakeReq = { headers: { cookie: 'pf_session=' + sid } };
  const sess = await lib.getSession(fakeReq);
  const sessOk = sess && sess.sub === SUB;
  console.log(sessOk ? 'PASS session create/read' : 'FAIL session');
  await lib.destroySession(fakeReq);
  const sessGone = (await lib.getSession(fakeReq)) === null;
  console.log(sessGone ? 'PASS session destroy' : 'FAIL session destroy');

  // --- 4. Cleanup ---
  await pool.query('DELETE FROM user_usage WHERE user_id = $1', [SUB]);
  await pool.query('DELETE FROM sessions WHERE sub = $1', [SUB]);
  await pool.end();

  const all = guardRejects && seqOk && raceOk && sessOk && sessGone;
  console.log(all ? '\n✅ ALL SELF-TESTS PASSED' : '\n❌ SOME TESTS FAILED');
  process.exit(all ? 0 : 1);
}

main().catch(e => { console.error('Self-test crashed:', e); process.exit(1); });
