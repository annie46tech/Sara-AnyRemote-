-- Sara (AnyRemote) Phase 3 Signaling & Persistence Schema (SQLite / PostgreSQL-aligned)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  id TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'tester', 'developer', 'admin')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  disabled_at TEXT
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id);

CREATE TABLE IF NOT EXISTS devices (
  device_id TEXT PRIMARY KEY,
  owner_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  device_name TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('windows', 'android', 'ios', 'web', 'mobile')),
  ed25519_pub_b64u TEXT NOT NULL UNIQUE,
  x25519_pub_b64u TEXT NOT NULL UNIQUE,
  app_version TEXT,
  last_seen_at TEXT,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_devices_owner ON devices(owner_user_id);

CREATE TABLE IF NOT EXISTS pairing_requests (
  id TEXT PRIMARY KEY,
  host_device_id TEXT NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  client_device_id TEXT NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  allow_clipboard INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  decided_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_pairing_host_client ON pairing_requests(host_device_id, client_device_id, status);

CREATE TABLE IF NOT EXISTS device_trust_links (
  id TEXT PRIMARY KEY,
  host_device_id TEXT NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  client_device_id TEXT NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  allow_clipboard INTEGER NOT NULL DEFAULT 0,
  require_confirmation INTEGER NOT NULL DEFAULT 1,
  approved_at TEXT NOT NULL,
  revoked_at TEXT,
  UNIQUE(host_device_id, client_device_id)
);
CREATE INDEX IF NOT EXISTS idx_trust_host_client ON device_trust_links(host_device_id, client_device_id);

CREATE TABLE IF NOT EXISTS sessions (
  session_id TEXT PRIMARY KEY,
  host_device_id TEXT NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  client_device_id TEXT NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  state TEXT NOT NULL CHECK (state IN ('requested', 'active', 'rejected', 'terminated', 'timed_out')),
  path_kind TEXT NOT NULL DEFAULT 'unknown' CHECK (path_kind IN ('unknown', 'lan_direct', 'p2p_stun', 'turn_udp', 'turn_tls')),
  started_at TEXT NOT NULL,
  ended_at TEXT,
  end_reason TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_host ON sessions(host_device_id, started_at);
CREATE INDEX IF NOT EXISTS idx_sessions_client ON sessions(client_device_id, started_at);

CREATE TABLE IF NOT EXISTS device_revocations (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  revoked_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  revoked_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_revocations_device ON device_revocations(device_id);

CREATE TABLE IF NOT EXISTS replay_nonces (
  device_id TEXT NOT NULL,
  nonce TEXT NOT NULL,
  expires_at_unix INTEGER NOT NULL,
  PRIMARY KEY (device_id, nonce)
);
CREATE INDEX IF NOT EXISTS idx_replay_expires ON replay_nonces(expires_at_unix);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('user', 'device', 'system')),
  actor_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  target_id TEXT,
  outcome TEXT NOT NULL CHECK (outcome IN ('allowed', 'denied', 'info')),
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
