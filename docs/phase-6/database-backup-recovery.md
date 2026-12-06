# Sara (AnyRemote) — Database Backup & Disaster Recovery Guide

**Component:** `signaling-server/` (`node:sqlite` WAL storage + `migrations/001_initial.sql`)  
**Baseline Version:** `0.2.0-beta.1`

---

## 1. Database Inventory & Critical Tables

`signaling-server/src/db/database.ts` opens SQLite in `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;` and executes idempotent `.sql` migrations from `signaling-server/migrations/` tracked in `schema_migrations`:

| Table | Purpose | Recovery Criticality |
| --- | --- | --- |
| `users` | Account email, salted scrypt password hash, display name, RBAC role (`user`, `tester`, `developer`, `admin`), disabled status | **Critical** |
| `user_sessions` | SHA-256 hashes of opaque refresh tokens, expiry, revocation status | High (re-login recovers if lost) |
| `devices` | Device Crockford ID, owner mapping, platform, immutable Ed25519 + X25519 public keys, `revoked_at` | **Critical** |
| `pairing_requests` | Short-lived pending/approved/rejected pairing records (`ttl = 120s`) | Medium |
| `device_trust_links` | Persistent host↔client authorization pairs (`allow_clipboard`, `require_confirmation`, `revoked_at`) | **Critical** |
| `sessions` | Historical remote session metadata (`session_id`, `state`, `path_kind`, timestamps, `end_reason`) | Medium (audit/analytics) |
| `device_revocations` | Immutable audit log of compromised/lost device revocations | **Critical (Security)** |
| `replay_nonces` | Ephemeral anti-replay cache `(device_id, nonce, expires_at_unix)` pruned by `runRetentionCleanup()` | Low (short TTL `120s`) |
| `audit_logs` | Security and operator audit events (`created_at` indexed) | High (compliance/forensics) |

> **Zero Secret Storage Principle:** SQLite **never** stores private Ed25519 keys, private X25519 keys, TURN shared secrets, plaintext passwords, or remote desktop video/input payloads.

---

## 2. Live Hot-Backup Procedure (`DatabaseStore.backupTo`)

Because SQLite runs with Write-Ahead Logging (`WAL`), raw file copying (`cp sara-signaling.sqlite ...`) without checkpointing or using the SQLite Online Backup API risks missing uncheckpointed `-wal` pages or capturing torn transactions.

`DatabaseStore.backupTo(destinationPath)` in `signaling-server/src/db/database.ts` wraps Node.js's built-in `backup(this.db, resolved)` API from `node:sqlite`:

```ts
async backupTo(destinationPath: string): Promise<number> {
  const resolved = path.resolve(destinationPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  return await backup(this.db, resolved);
}
```

### Recommended Production Backup Cadence
- **RPO Target (Public Beta):** `<= 15 minutes` (or hourly cron + pre-migration snapshot).
- **Pre-Upgrade Mandatory Backup:** Always run a consistent backup before deploying new migrations or binary updates.
- **Retention & Encryption at Rest:** Encrypt nightly snapshots (e.g., `age` or KMS-encrypted object storage bucket) even though keys stored are public keys and salted hashes, protecting user emails and audit trails. Keep `7` daily, `4` weekly snapshots.

---

## 3. Restore & Rollback Procedure

### Step-by-Step Recovery Runbook
1. **Stop Signaling Container / Process** cleanly so all open file handles and locks release (`SIGTERM` waits for graceful `app.close()`).
2. **Quarantine Corrupt DB Files:** Move `sara-signaling.sqlite`, `sara-signaling.sqlite-wal`, and `sara-signaling.sqlite-shm` to a quarantine directory (`/data/quarantine-<timestamp>/`). **Do not leave stale `-wal` or `-shm` sidecars next to a restored `.sqlite` file.**
3. **Copy Verified Snapshot:** Copy the latest verified snapshot to `$SARA_DB_PATH` (`0600` permissions owned by `node:node`).
4. **Verify Schema & Integrity:** Start `signaling-server` (or run `PRAGMA integrity_check;`) and check `/api/v1/health` reports `"database": "ok"`.
5. **Re-apply Revocations Since Snapshot (If Available):** Review `audit_logs` / incident tickets after the snapshot timestamp and re-revoke any device reported compromised during the RPO window.

### Forward Migration & Rollback Policy
- Schema changes in `signaling-server/migrations/` are additive and strictly ordered (`001_initial.sql`, `002_*.sql`, ...).
- If a release fails health checks immediately after applying a new migration, **restore the pre-migration snapshot** rather than writing destructive `DROP` down-migrations in production.

---

## 4. Verified Backup & Restore Test Evidence (Phase 6)

Automated Vitest drill executed in `signaling-server/test/signaling.test.ts` (`creates a consistent live SQLite backup and restores users, devices, and trust links without data loss`):

1. Booted live `buildApp()` using disk-backed WAL SQLite (`live.sqlite`).
2. Registered user `backup-owner@example.com`, enrolled `PC` and `MOB` devices, authenticated both over WebSocket, and activated a `device_trust_links` entry.
3. Executed `await ctx.db.backupTo(backupDbPath)` while SQLite remained open in `WAL` mode (`totalPages > 0` verified).
4. Mutated live state post-backup by revoking `Backup-Client` (`POST /api/v1/devices/:id/revoke`).
5. Closed the server cleanly, removed live `.sqlite` / `-wal` / `-shm` files, restored `backup.sqlite` to `live.sqlite`, and opened a fresh `DatabaseStore(liveDbPath)`.
6. Asserted `findUserById`, `findDeviceById`, `revokedAt === null`, and `hasActiveTrustLink === true` all restored cleanly with zero data loss (`12/12` Vitest tests passing).
