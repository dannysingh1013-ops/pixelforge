// Creates the PixelForge usage tables in Neon Postgres.
// Reads DATABASE_URL from the environment (.env.local after `vercel env pull`).
// Safe to run repeatedly: uses IF NOT EXISTS / idempotent statements.
// Usage: npm run db:init
const fs = require('fs');
const path = require('path');

// Load .env.local if present (created by `vercel env pull`).
// Strip surrounding double quotes — `vercel env pull` quotes values that
// contain special characters (e.g. Neon URLs with & and :).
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

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL not found. Run `vercel env pull` first.');
  process.exit(1);
}

const { Pool } = require('pg');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: true }
});

const SCHEMA = `
CREATE TABLE IF NOT EXISTS user_usage (
  id           BIGSERIAL PRIMARY KEY,
  user_id      TEXT NOT NULL UNIQUE,
  email        TEXT NOT NULL DEFAULT '',
  usage_count  INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  sid          TEXT PRIMARY KEY,
  sub          TEXT NOT NULL,
  email        TEXT NOT NULL DEFAULT '',
  name         TEXT NOT NULL DEFAULT '',
  picture      TEXT NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_sub ON sessions (sub);
`;

async function main() {
  await pool.query(SCHEMA);
  await pool.query(fs.readFileSync(path.join(__dirname, "commerce.sql"), "utf8"));
  console.log('✓ Tables ready: user_usage, sessions');
  // Sanity check
  const r = await pool.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name"
  );
  console.log('  Tables in public schema:', r.rows.map(x => x.table_name).join(', '));
  await pool.end();
}

main().catch((e) => { console.error('Migration failed:', e.message); process.exit(1); });
