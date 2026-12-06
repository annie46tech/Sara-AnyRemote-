# AnyRemote — PostgreSQL & Redis Database Schema Specification

**Primary Store:** PostgreSQL 16 (normalized relational schema, parameterized SQL queries)  
**Ephemeral Store:** Redis 7 (presence, nonces, sliding-window rate limits, WSS cross-node pub/sub)

---

## 1. Entity-Relationship Overview

```mermaid
erDiagram
    USERS ||--o{ USER_SESSIONS : holds
    USERS ||--o{ DEVICES : owns
    USERS ||--o| TELEMETRY_CONSENTS : governs
    USERS ||--o{ TELEMETRY_SAMPLES : submits
    USERS ||--o{ CRASH_REPORTS : files
    USERS ||--o{ FEEDBACK_SUBMISSIONS : sends
    DEVICES ||--o{ DEVICE_TRUST_LINKS : host_links
    DEVICES ||--o{ DEVICE_TRUST_LINKS : client_links
    DEVICES ||--o{ SESSION_AUDITS : participates
    APP_RELEASES ||--o{ TELEMETRY_SAMPLES : tracks_version
```

---

## 2. PostgreSQL 16 DDL Schema

```sql
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. User Accounts & Roles
CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           TEXT NOT NULL UNIQUE,
    email_verified  BOOLEAN NOT NULL DEFAULT FALSE,
    password_hash   TEXT NOT NULL,               -- Argon2id PHC string
    display_name    TEXT NOT NULL,
    role            TEXT NOT NULL DEFAULT 'tester' CHECK (role IN ('user', 'tester', 'developer', 'admin')),
    totp_secret_enc TEXT,                        -- AES-256-GCM encrypted server-side KEK if MFA enabled
    mfa_enabled     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    disabled_at     TIMESTAMPTZ
);

-- 2. Web/App Refresh Session Family (Rotation + Reuse Detection)
CREATE TABLE user_sessions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_family_id     UUID NOT NULL,
    refresh_token_hash  TEXT NOT NULL UNIQUE,    -- SHA-256(refreshToken)
    user_agent          TEXT,
    ip_prefix           TEXT,                    -- Masked /24 IPv4 or /48 IPv6 for security audit only
    expires_at          TIMESTAMPTZ NOT NULL,
    revoked_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_user_sessions_user ON user_sessions(user_id) WHERE revoked_at IS NULL;

-- 3. Registered Cryptographic Devices (PC, Android, iOS, Browser)
CREATE TABLE devices (
    device_id        TEXT PRIMARY KEY,           -- e.g. PC-XXXX-XXXX, MOB-XXXX-XXXX, WEB-XXXX-XXXX
    owner_user_id    UUID REFERENCES users(id) ON DELETE SET NULL,
    device_name      TEXT NOT NULL,
    platform         TEXT NOT NULL CHECK (platform IN ('windows', 'android', 'ios', 'web')),
    ed25519_pub_b64u TEXT NOT NULL UNIQUE,       -- Unpadded Base64Url (32 bytes)
    x25519_pub_b64u  TEXT NOT NULL UNIQUE,       -- Unpadded Base64Url (32 bytes)
    app_version      TEXT,
    os_version       TEXT,
    last_seen_at     TIMESTAMPTZ,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at       TIMESTAMPTZ
);
CREATE INDEX idx_devices_owner ON devices(owner_user_id) WHERE revoked_at IS NULL;

-- 4. Explicit Cryptographic Pairings (Host <-> Client ACLs)
CREATE TABLE device_trust_links (
    id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    host_device_id           TEXT NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
    client_device_id         TEXT NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
    allow_clipboard          BOOLEAN NOT NULL DEFAULT FALSE,
    require_confirmation     BOOLEAN NOT NULL DEFAULT TRUE,
    approved_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at               TIMESTAMPTZ,
    UNIQUE (host_device_id, client_device_id)
);
CREATE INDEX idx_trust_active ON device_trust_links(host_device_id, client_device_id) WHERE revoked_at IS NULL;

-- 5. Session Metadata Audit Trail (No content, no keystrokes, no screenshots)
CREATE TABLE session_audits (
    session_id        TEXT PRIMARY KEY,
    host_device_id    TEXT NOT NULL REFERENCES devices(device_id),
    client_device_id  TEXT NOT NULL REFERENCES devices(device_id),
    path_kind         TEXT NOT NULL DEFAULT 'unknown' CHECK (path_kind IN ('unknown', 'lan_direct', 'p2p_stun', 'turn_udp', 'turn_tls')),
    started_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at          TIMESTAMPTZ,
    end_reason        TEXT
);
CREATE INDEX idx_session_audits_host ON session_audits(host_device_id, started_at DESC);

-- 6. Explicit Diagnostic Telemetry Consent Ledger
CREATE TABLE telemetry_consents (
    user_id            UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    consented          BOOLEAN NOT NULL DEFAULT FALSE,
    consent_version    TEXT NOT NULL DEFAULT 'v1.0',
    consented_at       TIMESTAMPTZ,
    withdrawn_at       TIMESTAMPTZ,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Privacy-Preserving Beta Performance Telemetry (Strictly Metrics Only)
CREATE TABLE telemetry_samples (
    id                 BIGSERIAL PRIMARY KEY,
    user_id            UUID REFERENCES users(id) ON DELETE SET NULL,
    device_id          TEXT REFERENCES devices(device_id) ON DELETE SET NULL,
    platform           TEXT NOT NULL CHECK (platform IN ('windows', 'android', 'ios', 'web')),
    app_version        TEXT NOT NULL,
    device_model_class TEXT,                     -- Coarsened hardware tier / GPU vendor (e.g., 'AMD RDNA2', 'Snapdragon')
    connection_success BOOLEAN NOT NULL,
    failure_code       TEXT,                     -- Coarse enum only (e.g., 'ice_timeout', 'dtls_mismatch', 'host_offline')
    path_kind          TEXT,
    stream_width       SMALLINT,
    stream_height      SMALLINT,
    host_fps           SMALLINT,
    client_fps         SMALLINT,
    bitrate_kbps       INTEGER,
    rtt_ms             INTEGER,
    packet_loss_pct    NUMERIC(5,2),
    codec_name         TEXT,                     -- 'H264' / 'HEVC'
    hw_accelerated     BOOLEAN,
    recorded_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_telemetry_recorded ON telemetry_samples(recorded_at DESC, platform, app_version);

-- 8. Anonymized Crash & Error Reports
CREATE TABLE crash_reports (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            UUID REFERENCES users(id) ON DELETE SET NULL,
    platform           TEXT NOT NULL CHECK (platform IN ('windows', 'android', 'ios', 'web')),
    app_version        TEXT NOT NULL,
    error_code         TEXT NOT NULL,
    stack_summary      TEXT NOT NULL,            -- Server-scrubbed (username/paths stripped; max 4KB)
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Beta User Feedback & Bug Reports
CREATE TABLE feedback_submissions (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            UUID REFERENCES users(id) ON DELETE SET NULL,
    category           TEXT NOT NULL CHECK (category IN ('bug', 'feature', 'performance', 'general')),
    platform           TEXT CHECK (platform IN ('windows', 'android', 'ios', 'web')),
    app_version        TEXT,
    subject            TEXT NOT NULL,
    description        TEXT NOT NULL,
    status             TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'triaged', 'in_progress', 'resolved', 'closed')),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Verified Application Releases (Downloads Center Source of Truth)
CREATE TABLE app_releases (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    platform           TEXT NOT NULL CHECK (platform IN ('windows', 'android', 'ios')),
    version            TEXT NOT NULL,            -- SemVer e.g. '0.2.0-beta.1'
    channel            TEXT NOT NULL CHECK (channel IN ('beta', 'stable')),
    file_name          TEXT NOT NULL,            -- e.g. 'AnyRemote-Setup-0.2.0-beta.1.msi', 'anyremote-0.2.0-beta.1.apk'
    artifact_url       TEXT NOT NULL,
    sha256_hex         CHAR(64) NOT NULL,
    size_bytes         BIGINT NOT NULL,
    min_os_req         TEXT NOT NULL,
    changelog_md       TEXT NOT NULL,
    install_guide_md   TEXT NOT NULL,
    is_verified        BOOLEAN NOT NULL DEFAULT FALSE,  -- Must be TRUE before Downloads API exposes it
    is_published       BOOLEAN NOT NULL DEFAULT FALSE,
    released_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (platform, version)
);
```

### Privacy Enforcement Policy on `telemetry_samples` & `crash_reports`
- **Hard Schema Exclusion:** No columns exist anywhere for desktop screenshots, keyboard scan codes, typed characters, clipboard strings, file system paths, usernames, or IP addresses.
- **Consent Withdrawal Purge:** Calling `PUT /beta/consent` with `{ "consented": false }` records `withdrawn_at = NOW()` and immediately runs `DELETE FROM telemetry_samples WHERE user_id = $1;` + `DELETE FROM crash_reports WHERE user_id = $1;`.

---

## 3. Redis 7 Key-Space Design

| Key Pattern | Value / Structure | TTL | Purpose |
| :--- | :--- | :--- | :--- |
| `presence:{deviceId}` | JSON `{ nodeId, ipHash, appVersion, ts }` | `45s` | Tracks live online status of WebSocket-connected hosts & clients |
| `sig:nonce:{connId}` | Base64Url 32-byte nonce | `30s` | Single-use `auth_challenge` replay prevention |
| `replay:{deviceId}:{sigPrefix}` | `"1"` | `120s` | Distributed duplicate signature rejection across WSS replicas |
| `host:enroll:{code6}` | `{ userId, expiresAt }` | `180s` | One-time code linking a Windows Host (`TrayApp`) to a web user account |
| `ws:route:{deviceId}` | Redis Pub/Sub Channel | N/A | Forwards outbound `SignalingEnvelope` across horizontally scaled Fastify WSS pods |
| `rl:{bucket}:{key}` | Sliding counter / token bucket | `60s–900s` | Rate limiting for login, pairing, TURN minting, telemetry, and feedback |
