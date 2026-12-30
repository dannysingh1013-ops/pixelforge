CREATE TABLE IF NOT EXISTS support_limits (
  bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS press_accounts (
  account TEXT PRIMARY KEY, subscription TEXT UNIQUE NOT NULL, plan TEXT NOT NULL,
  period TEXT NOT NULL, cancel_requested BOOLEAN DEFAULT false
);
CREATE TABLE IF NOT EXISTS press_usage (
  account TEXT NOT NULL, month DATE NOT NULL, used INTEGER NOT NULL,
  PRIMARY KEY(account,month)
);
CREATE TABLE IF NOT EXISTS press_first_use (
  subscription TEXT PRIMARY KEY, first_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
