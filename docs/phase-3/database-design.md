# Sara (AnyRemote) — Phase 3 Database Design & Retention Policy

**Engine (Phase 3 Local/Single-Node):** Embedded SQLite via Node.js 22 native `node:sqlite` (`DatabaseSync`, WAL mode enabled, `foreign_keys = ON`)  
**Migration Path (Phase 4 Multi-Node):** Normalized relational DDL aligned with `docs/planning/database-schema.md` for direct migration to PostgreSQL 16.

---

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ DEVICES : owns
    USERS ||--o{ AUDIT_LOGS : triggers
    DEVICES ||--o{ PAIRING_REQUESTS : host_or_client
    DEVICES ||--o{ DEVICE_TRUST_LINKS : host_and_client
    DEVICES ||--o{ SESSIONS : participates
    DEVICES ||--o{ DEVICE_REVOCATIONS : target
```

---

## 2. Core Tables (Migration `001_initial.sql`)

| Table | Purpose | Sensitive Fields Policy |
| --- | --- | --- |
| `schema_migrations` | Tracks applied migration filenames and timestamps | None |
| `users` | Account ownership for device management & REST API auth | Stores `scrypt` salted hash only; zero plaintext passwords |
| `user_sessions` | Refresh token hashes for session revocation | SHA-256 digest only; raw tokens never persisted |
| `devices` | Registered PC/Mobile/Web device IDs, public keys, platform, `last_seen_at`, `revoked_at` | Public `ed25519_pub_b64u` & `x25519_pub_b64u` ONLY; **no private keys** |
| `pairing_requests` | Short-lived (`120s` TTL) pairing state transitions (`pending`, `approved`, `rejected`, `expired`) | Stores SHA-256 hash or reference ID—never stores raw HPKE private secrets |
| `device_trust_links` | Active (`revoked_at IS NULL`) bidirectional ACL linking `host_device_id` <-> `client_device_id` | Permission flags (`allow_clipboard`, `require_confirmation`) |
| `sessions` | Control session lifecycle (`requested`, `active`, `rejected`, `terminated`, `timed_out`) | Metadata only (timestamps, path kind, end reason — **no screenshots/keystrokes**) |
| `device_revocations` | Explicit revocation records (`device_id`, `revoked_by_user_id`, `reason`, `revoked_at`) | Immutable historical audit proof |
| `replay_nonces` | Used auth/pairing nonces with `expires_at` for cross-restart replay protection | Auto-pruned past TTL |
| `audit_logs` | Security audit events (`auth_failed`, `pairing_approved`, `device_revoked`, `rate_limited`, `session_rejected`) | Explicit scrubbing: never logs signatures, passwords, JWTs, or SDP strings |

---

## 3. Data Minimization & Retention Policies

1. **Zero Private Key Persistence:** Neither `Ed25519` nor `X25519` private keys ever touch the backend API, memory dumps, or database.
2. **PII Minimization:** User accounts collect only `email` and `display_name`. Device records store user-assigned device nickname (`device_name`) and cryptographic public keys. Telemetry, screen frames, clipboard contents, and keyboard input never traverse the signaling database.
3. **Retention Windows (Configured & Enforced by Cleanup Sweeps):**
   - `replay_nonces`: Purged immediately after `expires_at` (`<= 120s` TTL).
   - `pairing_requests`: Unapproved/expired requests pruned after `24 hours`.
   - `sessions`: Metadata retained up to `90 days` for abuse investigation & diagnostics.
   - `audit_logs` & `device_revocations`: Retained `180 days` for security traceability (redacted of tokens/secrets).
   - Account Deletion: Deleting a `user` cascades `user_sessions` and disassociates/revokes owned `devices` cleanly.
