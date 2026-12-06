-- Sara (AnyRemote) Phase 8 Private Beta Access Control: Expiring / Revocable Beta Invites
CREATE TABLE IF NOT EXISTS beta_invites (
  id TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL UNIQUE,
  invited_email TEXT,
  role_grant TEXT NOT NULL DEFAULT 'tester' CHECK (role_grant IN ('user', 'tester')),
  max_uses INTEGER NOT NULL DEFAULT 1,
  uses_count INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_beta_invites_hash ON beta_invites(code_hash);
CREATE INDEX IF NOT EXISTS idx_beta_invites_expires ON beta_invites(expires_at);
