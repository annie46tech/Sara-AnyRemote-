import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync, backup } from 'node:sqlite';

export type DevicePlatform = 'windows' | 'android' | 'ios' | 'web' | 'mobile';
export type UserRole = 'user' | 'tester' | 'developer' | 'admin';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  displayName: string;
  role: UserRole;
  createdAt: string;
}

export interface DeviceRecord {
  deviceId: string;
  ownerUserId: string | null;
  deviceName: string;
  platform: DevicePlatform;
  ed25519PubB64u: string;
  x25519PubB64u: string;
  appVersion: string | null;
  lastSeenAt: string | null;
  createdAt: string;
  revokedAt: string | null;
}

export interface PairingRecord {
  id: string;
  hostDeviceId: string;
  clientDeviceId: string;
  allowClipboard: boolean;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  expiresAt: string;
  createdAt: string;
  decidedAt: string | null;
}

export interface SessionRecord {
  sessionId: string;
  hostDeviceId: string;
  clientDeviceId: string;
  state: 'requested' | 'active' | 'rejected' | 'terminated' | 'timed_out';
  pathKind: 'unknown' | 'lan_direct' | 'p2p_stun' | 'turn_udp' | 'turn_tls';
  startedAt: string;
  endedAt: string | null;
  endReason: string | null;
}

const DEFAULT_MIGRATION_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../migrations'
);

export class DatabaseStore {
  private readonly db: DatabaseSync;

  constructor(dbPath: string, migrationsDir: string = DEFAULT_MIGRATION_DIR) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    this.applyMigrations(migrationsDir);
  }

  private applyMigrations(migrationsDir: string): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      );
    `);

    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const exists = this.db
        .prepare('SELECT id FROM schema_migrations WHERE id = ?')
        .get(file) as { id: string } | undefined;
      if (exists) continue;

      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      this.db.exec(sql);
      this.db
        .prepare('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)')
        .run(file, new Date().toISOString());
    }
  }

  async backupTo(destinationPath: string): Promise<number> {
    const resolved = path.resolve(destinationPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    return await backup(this.db, resolved);
  }

  close(): void {
    this.db.close();
  }

  // --- Users & Refresh Sessions ---

  createUser(params: {
    email: string;
    passwordHash: string;
    displayName: string;
    role?: UserRole;
  }): UserRecord {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const normalizedEmail = params.email.trim().toLowerCase();
    const role: UserRole = params.role ?? 'user';

    this.db
      .prepare(
        `INSERT INTO users (id, email, password_hash, display_name, role, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, normalizedEmail, params.passwordHash, params.displayName.trim(), role, now, now);

    return {
      id,
      email: normalizedEmail,
      passwordHash: params.passwordHash,
      displayName: params.displayName.trim(),
      role,
      createdAt: now,
    };
  }

  findUserByEmail(email: string): UserRecord | null {
    const row = this.db
      .prepare(
        `SELECT id, email, password_hash, display_name, role, created_at
         FROM users WHERE email = ? AND disabled_at IS NULL`
      )
      .get(email.trim().toLowerCase()) as
      | {
          id: string;
          email: string;
          password_hash: string;
          display_name: string;
          role: UserRole;
          created_at: string;
        }
      | undefined;

    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      passwordHash: row.password_hash,
      displayName: row.display_name,
      role: row.role,
      createdAt: row.created_at,
    };
  }

  findUserById(id: string): UserRecord | null {
    const row = this.db
      .prepare(
        `SELECT id, email, password_hash, display_name, role, created_at
         FROM users WHERE id = ? AND disabled_at IS NULL`
      )
      .get(id) as
      | {
          id: string;
          email: string;
          password_hash: string;
          display_name: string;
          role: UserRole;
          created_at: string;
        }
      | undefined;

    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      passwordHash: row.password_hash,
      displayName: row.display_name,
      role: row.role,
      createdAt: row.created_at,
    };
  }

  createRefreshSession(userId: string, refreshTokenHash: string, expiresAtIso: string): void {
    this.db
      .prepare(
        `INSERT INTO user_sessions (id, user_id, refresh_token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(crypto.randomUUID(), userId, refreshTokenHash, expiresAtIso, new Date().toISOString());
  }

  rotateRefreshSession(
    oldHash: string,
    newHash: string,
    newExpiresAtIso: string
  ): { userId: string } | null {
    const row = this.db
      .prepare(
        `SELECT id, user_id, expires_at, revoked_at FROM user_sessions WHERE refresh_token_hash = ?`
      )
      .get(oldHash) as
      | { id: string; user_id: string; expires_at: string; revoked_at: string | null }
      | undefined;

    if (!row || row.revoked_at !== null || Date.parse(row.expires_at) <= Date.now()) {
      return null;
    }

    const now = new Date().toISOString();
    this.db.prepare(`UPDATE user_sessions SET revoked_at = ? WHERE id = ?`).run(now, row.id);
    this.createRefreshSession(row.user_id, newHash, newExpiresAtIso);
    return { userId: row.user_id };
  }

  revokeRefreshSession(tokenHash: string): void {
    this.db
      .prepare(`UPDATE user_sessions SET revoked_at = ? WHERE refresh_token_hash = ? AND revoked_at IS NULL`)
      .run(new Date().toISOString(), tokenHash);
  }

  // --- Devices & Revocation ---

  upsertDevice(params: {
    deviceId: string;
    ownerUserId?: string | null;
    deviceName: string;
    platform: DevicePlatform;
    ed25519PubB64u: string;
    x25519PubB64u: string;
    appVersion?: string | null;
  }): DeviceRecord {
    const existing = this.findDeviceById(params.deviceId);
    const now = new Date().toISOString();

    if (existing) {
      if (existing.ed25519PubB64u !== params.ed25519PubB64u) {
        throw new Error('DEVICE_KEY_MISMATCH');
      }
      if (
        params.ownerUserId &&
        existing.ownerUserId &&
        existing.ownerUserId !== params.ownerUserId
      ) {
        throw new Error('DEVICE_OWNED_BY_OTHER_USER');
      }
      const nextOwner = params.ownerUserId ?? existing.ownerUserId;
      this.db
        .prepare(
          `UPDATE devices
           SET owner_user_id = ?, device_name = ?, x25519_pub_b64u = ?, app_version = COALESCE(?, app_version), last_seen_at = ?
           WHERE device_id = ?`
        )
        .run(
          nextOwner,
          params.deviceName,
          params.x25519PubB64u,
          params.appVersion ?? null,
          now,
          params.deviceId
        );
      return this.findDeviceById(params.deviceId)!;
    }

    this.db
      .prepare(
        `INSERT INTO devices (device_id, owner_user_id, device_name, platform, ed25519_pub_b64u, x25519_pub_b64u, app_version, last_seen_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        params.deviceId,
        params.ownerUserId ?? null,
        params.deviceName,
        params.platform,
        params.ed25519PubB64u,
        params.x25519PubB64u,
        params.appVersion ?? null,
        now,
        now
      );

    return this.findDeviceById(params.deviceId)!;
  }

  findDeviceById(deviceId: string): DeviceRecord | null {
    const row = this.db
      .prepare(
        `SELECT device_id, owner_user_id, device_name, platform, ed25519_pub_b64u, x25519_pub_b64u, app_version, last_seen_at, created_at, revoked_at
         FROM devices WHERE device_id = ?`
      )
      .get(deviceId) as
      | {
          device_id: string;
          owner_user_id: string | null;
          device_name: string;
          platform: DevicePlatform;
          ed25519_pub_b64u: string;
          x25519_pub_b64u: string;
          app_version: string | null;
          last_seen_at: string | null;
          created_at: string;
          revoked_at: string | null;
        }
      | undefined;

    if (!row) return null;
    return {
      deviceId: row.device_id,
      ownerUserId: row.owner_user_id,
      deviceName: row.device_name,
      platform: row.platform,
      ed25519PubB64u: row.ed25519_pub_b64u,
      x25519PubB64u: row.x25519_pub_b64u,
      appVersion: row.app_version,
      lastSeenAt: row.last_seen_at,
      createdAt: row.created_at,
      revokedAt: row.revoked_at,
    };
  }

  listDevicesByOwner(userId: string): DeviceRecord[] {
    const rows = this.db
      .prepare(
        `SELECT device_id, owner_user_id, device_name, platform, ed25519_pub_b64u, x25519_pub_b64u, app_version, last_seen_at, created_at, revoked_at
         FROM devices WHERE owner_user_id = ? ORDER BY created_at DESC`
      )
      .all(userId) as Array<{
      device_id: string;
      owner_user_id: string | null;
      device_name: string;
      platform: DevicePlatform;
      ed25519_pub_b64u: string;
      x25519_pub_b64u: string;
      app_version: string | null;
      last_seen_at: string | null;
      created_at: string;
      revoked_at: string | null;
    }>;

    return rows.map((row) => ({
      deviceId: row.device_id,
      ownerUserId: row.owner_user_id,
      deviceName: row.device_name,
      platform: row.platform,
      ed25519PubB64u: row.ed25519_pub_b64u,
      x25519PubB64u: row.x25519_pub_b64u,
      appVersion: row.app_version,
      lastSeenAt: row.last_seen_at,
      createdAt: row.created_at,
      revokedAt: row.revoked_at,
    }));
  }

  touchDeviceLastSeen(deviceId: string): void {
    this.db
      .prepare(`UPDATE devices SET last_seen_at = ? WHERE device_id = ?`)
      .run(new Date().toISOString(), deviceId);
  }

  isDeviceRevoked(deviceId: string): boolean {
    const d = this.db
      .prepare(`SELECT revoked_at FROM devices WHERE device_id = ?`)
      .get(deviceId) as { revoked_at: string | null } | undefined;
    if (d && d.revoked_at !== null) return true;
    const rev = this.db
      .prepare(`SELECT id FROM device_revocations WHERE device_id = ? LIMIT 1`)
      .get(deviceId) as { id: string } | undefined;
    return Boolean(rev);
  }

  revokeDevice(deviceId: string, revokedByUserId: string | null, reason: string): void {
    const now = new Date().toISOString();
    this.db.prepare(`UPDATE devices SET revoked_at = ? WHERE device_id = ?`).run(now, deviceId);
    this.db
      .prepare(
        `UPDATE device_trust_links SET revoked_at = ?
         WHERE (host_device_id = ? OR client_device_id = ?) AND revoked_at IS NULL`
      )
      .run(now, deviceId, deviceId);
    this.db
      .prepare(
        `UPDATE sessions SET state = 'terminated', ended_at = ?, end_reason = ?
         WHERE (host_device_id = ? OR client_device_id = ?) AND state IN ('requested', 'active')`
      )
      .run(now, 'device_revoked', deviceId, deviceId);
    this.db
      .prepare(
        `INSERT INTO device_revocations (id, device_id, revoked_by_user_id, reason, revoked_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(crypto.randomUUID(), deviceId, revokedByUserId, reason, now);
  }

  // --- Pairings & Trust Links ---

  createPairingRequest(params: {
    hostDeviceId: string;
    clientDeviceId: string;
    allowClipboard?: boolean;
    ttlSeconds?: number;
  }): PairingRecord {
    const now = new Date();
    const ttlMs = (params.ttlSeconds ?? 120) * 1000;
    const expiresAt = new Date(now.getTime() + ttlMs).toISOString();
    const id = crypto.randomUUID();
    const allowClip = params.allowClipboard ? 1 : 0;

    this.db
      .prepare(
        `INSERT INTO pairing_requests (id, host_device_id, client_device_id, allow_clipboard, status, expires_at, created_at)
         VALUES (?, ?, ?, ?, 'pending', ?, ?)`
      )
      .run(id, params.hostDeviceId, params.clientDeviceId, allowClip, expiresAt, now.toISOString());

    return {
      id,
      hostDeviceId: params.hostDeviceId,
      clientDeviceId: params.clientDeviceId,
      allowClipboard: Boolean(params.allowClipboard),
      status: 'pending',
      expiresAt,
      createdAt: now.toISOString(),
      decidedAt: null,
    };
  }

  findPairingById(id: string): PairingRecord | null {
    const row = this.db
      .prepare(
        `SELECT id, host_device_id, client_device_id, allow_clipboard, status, expires_at, created_at, decided_at
         FROM pairing_requests WHERE id = ?`
      )
      .get(id) as
      | {
          id: string;
          host_device_id: string;
          client_device_id: string;
          allow_clipboard: number;
          status: PairingRecord['status'];
          expires_at: string;
          created_at: string;
          decided_at: string | null;
        }
      | undefined;

    if (!row) return null;
    return {
      id: row.id,
      hostDeviceId: row.host_device_id,
      clientDeviceId: row.client_device_id,
      allowClipboard: row.allow_clipboard === 1,
      status: row.status,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
      decidedAt: row.decided_at,
    };
  }

  decidePendingPairings(
    hostDeviceId: string,
    clientDeviceId: string,
    approved: boolean,
    allowClipboard = false
  ): void {
    const now = new Date().toISOString();
    const nextStatus = approved ? 'approved' : 'rejected';

    this.db
      .prepare(
        `UPDATE pairing_requests SET status = ?, decided_at = ?
         WHERE host_device_id = ? AND client_device_id = ? AND status = 'pending'`
      )
      .run(nextStatus, now, hostDeviceId, clientDeviceId);

    if (approved) {
      this.grantTrustLink(hostDeviceId, clientDeviceId, allowClipboard);
    }
  }

  decidePairingById(pairingId: string, approved: boolean): PairingRecord | null {
    const rec = this.findPairingById(pairingId);
    if (!rec) return null;
    if (rec.status !== 'pending') return rec;
    if (Date.parse(rec.expiresAt) <= Date.now()) {
      this.db
        .prepare(`UPDATE pairing_requests SET status = 'expired', decided_at = ? WHERE id = ?`)
        .run(new Date().toISOString(), pairingId);
      return this.findPairingById(pairingId);
    }
    const now = new Date().toISOString();
    const status = approved ? 'approved' : 'rejected';
    this.db
      .prepare(`UPDATE pairing_requests SET status = ?, decided_at = ? WHERE id = ?`)
      .run(status, now, pairingId);
    if (approved) {
      this.grantTrustLink(rec.hostDeviceId, rec.clientDeviceId, rec.allowClipboard);
    }
    return this.findPairingById(pairingId);
  }

  grantTrustLink(hostDeviceId: string, clientDeviceId: string, allowClipboard = false): void {
    const now = new Date().toISOString();
    const existing = this.db
      .prepare(`SELECT id FROM device_trust_links WHERE host_device_id = ? AND client_device_id = ?`)
      .get(hostDeviceId, clientDeviceId) as { id: string } | undefined;

    if (existing) {
      this.db
        .prepare(
          `UPDATE device_trust_links SET allow_clipboard = ?, approved_at = ?, revoked_at = NULL WHERE id = ?`
        )
        .run(allowClipboard ? 1 : 0, now, existing.id);
      return;
    }

    this.db
      .prepare(
        `INSERT INTO device_trust_links (id, host_device_id, client_device_id, allow_clipboard, approved_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(crypto.randomUUID(), hostDeviceId, clientDeviceId, allowClipboard ? 1 : 0, now);
  }

  revokeTrustLinkBetween(deviceA: string, deviceB: string): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE device_trust_links SET revoked_at = ?
         WHERE ((host_device_id = ? AND client_device_id = ?) OR (host_device_id = ? AND client_device_id = ?))
           AND revoked_at IS NULL`
      )
      .run(now, deviceA, deviceB, deviceB, deviceA);
  }

  listTrustLinksForUser(userId: string): Array<{
    id: string;
    hostDeviceId: string;
    clientDeviceId: string;
    allowClipboard: boolean;
    requireConfirmation: boolean;
    approvedAt: string;
  }> {
    return this.db
      .prepare(
        `SELECT DISTINCT t.id, t.host_device_id AS hostDeviceId, t.client_device_id AS clientDeviceId,
                t.allow_clipboard AS allowClipboardInt, t.require_confirmation AS requireConfirmationInt,
                t.approved_at AS approvedAt
         FROM device_trust_links t
         JOIN devices d ON (d.device_id = t.host_device_id OR d.device_id = t.client_device_id)
         WHERE d.owner_user_id = ? AND t.revoked_at IS NULL
         ORDER BY t.approved_at DESC`
      )
      .all(userId)
      .map((r: Record<string, unknown>) => ({
        id: String(r.id),
        hostDeviceId: String(r.hostDeviceId),
        clientDeviceId: String(r.clientDeviceId),
        allowClipboard: Number(r.allowClipboardInt) === 1,
        requireConfirmation: Number(r.requireConfirmationInt) === 1,
        approvedAt: String(r.approvedAt),
      }));
  }

  hasActiveTrustLink(deviceA: string, deviceB: string): boolean {
    if (this.isDeviceRevoked(deviceA) || this.isDeviceRevoked(deviceB)) {
      return false;
    }
    const row = this.db
      .prepare(
        `SELECT id FROM device_trust_links
         WHERE ((host_device_id = ? AND client_device_id = ?) OR (host_device_id = ? AND client_device_id = ?))
           AND revoked_at IS NULL
         LIMIT 1`
      )
      .get(deviceA, deviceB, deviceB, deviceA) as { id: string } | undefined;
    return Boolean(row);
  }

  // --- Sessions ---

  createSession(params: {
    sessionId: string;
    hostDeviceId: string;
    clientDeviceId: string;
    pathKind?: SessionRecord['pathKind'];
  }): SessionRecord {
    const now = new Date().toISOString();
    const pathKind = params.pathKind ?? 'unknown';
    this.db
      .prepare(
        `INSERT INTO sessions (session_id, host_device_id, client_device_id, state, path_kind, started_at)
         VALUES (?, ?, ?, 'requested', ?, ?)`
      )
      .run(params.sessionId, params.hostDeviceId, params.clientDeviceId, pathKind, now);
    return this.findSessionById(params.sessionId)!;
  }

  findSessionById(sessionId: string): SessionRecord | null {
    const row = this.db
      .prepare(
        `SELECT session_id, host_device_id, client_device_id, state, path_kind, started_at, ended_at, end_reason
         FROM sessions WHERE session_id = ?`
      )
      .get(sessionId) as
      | {
          session_id: string;
          host_device_id: string;
          client_device_id: string;
          state: SessionRecord['state'];
          path_kind: SessionRecord['pathKind'];
          started_at: string;
          ended_at: string | null;
          end_reason: string | null;
        }
      | undefined;

    if (!row) return null;
    return {
      sessionId: row.session_id,
      hostDeviceId: row.host_device_id,
      clientDeviceId: row.client_device_id,
      state: row.state,
      pathKind: row.path_kind,
      startedAt: row.started_at,
      endedAt: row.ended_at,
      endReason: row.end_reason,
    };
  }

  updateSessionState(
    sessionId: string,
    state: SessionRecord['state'],
    endReason?: string
  ): void {
    const isEnded = state === 'rejected' || state === 'terminated' || state === 'timed_out';
    const endedAt = isEnded ? new Date().toISOString() : null;
    this.db
      .prepare(
        `UPDATE sessions SET state = ?, ended_at = COALESCE(?, ended_at), end_reason = COALESCE(?, end_reason)
         WHERE session_id = ?`
      )
      .run(state, endedAt, endReason ?? null, sessionId);
  }

  listSessionsForUser(userId: string): SessionRecord[] {
    const rows = this.db
      .prepare(
        `SELECT DISTINCT s.session_id, s.host_device_id, s.client_device_id, s.state, s.path_kind, s.started_at, s.ended_at, s.end_reason
         FROM sessions s
         JOIN devices d ON (d.device_id = s.host_device_id OR d.device_id = s.client_device_id)
         WHERE d.owner_user_id = ?
         ORDER BY s.started_at DESC
         LIMIT 100`
      )
      .all(userId) as Array<{
      session_id: string;
      host_device_id: string;
      client_device_id: string;
      state: SessionRecord['state'];
      path_kind: SessionRecord['pathKind'];
      started_at: string;
      ended_at: string | null;
      end_reason: string | null;
    }>;

    return rows.map((r) => ({
      sessionId: r.session_id,
      hostDeviceId: r.host_device_id,
      clientDeviceId: r.client_device_id,
      state: r.state,
      pathKind: r.path_kind,
      startedAt: r.started_at,
      endedAt: r.ended_at,
      endReason: r.end_reason,
    }));
  }

  countActiveSessions(): number {
    const row = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM sessions WHERE state IN ('requested', 'active')`)
      .get() as { cnt: number };
    return Number(row.cnt);
  }

  // --- Replay Nonces & Audit Logs ---

  consumeNonce(deviceId: string, nonce: string, ttlSeconds = 120): boolean {
    const nowUnix = Math.floor(Date.now() / 1000);
    // Clean expired entries for this device before insert
    this.db
      .prepare(`DELETE FROM replay_nonces WHERE expires_at_unix <= ?`)
      .run(nowUnix);

    const existing = this.db
      .prepare(`SELECT nonce FROM replay_nonces WHERE device_id = ? AND nonce = ?`)
      .get(deviceId, nonce) as { nonce: string } | undefined;

    if (existing) {
      return false;
    }

    this.db
      .prepare(`INSERT INTO replay_nonces (device_id, nonce, expires_at_unix) VALUES (?, ?, ?)`)
      .run(deviceId, nonce, nowUnix + ttlSeconds);
    return true;
  }

  recordAudit(params: {
    actorType: 'user' | 'device' | 'system';
    actorId: string;
    eventType: string;
    targetId?: string | null;
    outcome: 'allowed' | 'denied' | 'info';
    metadata?: Record<string, string | number | boolean>;
  }): void {
    this.db
      .prepare(
        `INSERT INTO audit_logs (id, actor_type, actor_id, event_type, target_id, outcome, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        crypto.randomUUID(),
        params.actorType,
        params.actorId,
        params.eventType,
        params.targetId ?? null,
        params.outcome,
        JSON.stringify(params.metadata ?? {}),
        new Date().toISOString()
      );
  }

  listRecentAudits(limit = 50): Array<{
    id: string;
    actorType: string;
    actorId: string;
    eventType: string;
    targetId: string | null;
    outcome: string;
    metadataJson: string;
    createdAt: string;
  }> {
    return this.db
      .prepare(
        `SELECT id, actor_type AS actorType, actor_id AS actorId, event_type AS eventType,
                target_id AS targetId, outcome, metadata_json AS metadataJson, created_at AS createdAt
         FROM audit_logs ORDER BY created_at DESC LIMIT ?`
      )
      .all(limit) as Array<{
      id: string;
      actorType: string;
      actorId: string;
      eventType: string;
      targetId: string | null;
      outcome: string;
      metadataJson: string;
      createdAt: string;
    }>;
  }

  runRetentionCleanup(nowMs = Date.now()): void {
    const nowUnix = Math.floor(nowMs / 1000);
    this.db.prepare(`DELETE FROM replay_nonces WHERE expires_at_unix <= ?`).run(nowUnix);
    const dayAgo = new Date(nowMs - 24 * 3600 * 1000).toISOString();
    this.db
      .prepare(`DELETE FROM pairing_requests WHERE created_at < ? AND status != 'approved'`)
      .run(dayAgo);
  }

  // --- Beta Monitoring Counts & Private Beta Invite Access Control ---

  checkIntegrity(): boolean {
    try {
      const row = this.db.prepare(`SELECT 1 AS ok`).get() as { ok: number } | undefined;
      return row?.ok === 1;
    } catch {
      return false;
    }
  }

  countUsers(): number {
    const row = this.db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE disabled_at IS NULL`).get() as { cnt: number };
    return Number(row.cnt);
  }

  countRegisteredDevices(): number {
    const row = this.db.prepare(`SELECT COUNT(*) AS cnt FROM devices WHERE revoked_at IS NULL`).get() as { cnt: number };
    return Number(row.cnt);
  }

  createBetaInvite(params: {
    codeHash: string;
    invitedEmail?: string | null;
    roleGrant?: 'user' | 'tester';
    maxUses?: number;
    expiresAtIso: string;
    createdByUserId?: string | null;
  }): {
    id: string;
    invitedEmail: string | null;
    roleGrant: 'user' | 'tester';
    maxUses: number;
    usesCount: number;
    expiresAt: string;
    revokedAt: string | null;
    createdAt: string;
  } {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const roleGrant = params.roleGrant ?? 'tester';
    const maxUses = Math.max(1, Math.min(100, params.maxUses ?? 1));
    const normalizedEmail = params.invitedEmail ? params.invitedEmail.trim().toLowerCase() : null;

    this.db
      .prepare(
        `INSERT INTO beta_invites (id, code_hash, invited_email, role_grant, max_uses, uses_count, expires_at, created_by_user_id, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)`
      )
      .run(
        id,
        params.codeHash,
        normalizedEmail,
        roleGrant,
        maxUses,
        params.expiresAtIso,
        params.createdByUserId ?? null,
        now
      );

    return {
      id,
      invitedEmail: normalizedEmail,
      roleGrant,
      maxUses,
      usesCount: 0,
      expiresAt: params.expiresAtIso,
      revokedAt: null,
      createdAt: now,
    };
  }

  consumeBetaInvite(codeHash: string, email: string): { ok: true; inviteId: string; roleGrant: 'user' | 'tester' } | { ok: false; reason: string } {
    const row = this.db
      .prepare(
        `SELECT id, invited_email, role_grant, max_uses, uses_count, expires_at, revoked_at
         FROM beta_invites WHERE code_hash = ?`
      )
      .get(codeHash) as
      | {
          id: string;
          invited_email: string | null;
          role_grant: 'user' | 'tester';
          max_uses: number;
          uses_count: number;
          expires_at: string;
          revoked_at: string | null;
        }
      | undefined;

    if (!row) return { ok: false, reason: 'invalid_code' };
    if (row.revoked_at !== null) return { ok: false, reason: 'revoked' };
    if (Date.parse(row.expires_at) <= Date.now()) return { ok: false, reason: 'expired' };
    if (row.uses_count >= row.max_uses) return { ok: false, reason: 'exhausted' };

    const normalizedEmail = email.trim().toLowerCase();
    if (row.invited_email !== null && row.invited_email !== normalizedEmail) {
      return { ok: false, reason: 'email_mismatch' };
    }

    const updated = this.db
      .prepare(
        `UPDATE beta_invites
         SET uses_count = uses_count + 1
         WHERE id = ? AND revoked_at IS NULL AND uses_count < max_uses`
      )
      .run(row.id);

    if (Number(updated.changes) !== 1) {
      return { ok: false, reason: 'exhausted' };
    }

    return { ok: true, inviteId: row.id, roleGrant: row.role_grant };
  }

  listBetaInvites(limit = 50): Array<{
    id: string;
    invitedEmail: string | null;
    roleGrant: 'user' | 'tester';
    maxUses: number;
    usesCount: number;
    expiresAt: string;
    revokedAt: string | null;
    createdAt: string;
  }> {
    return this.db
      .prepare(
        `SELECT id, invited_email AS invitedEmail, role_grant AS roleGrant,
                max_uses AS maxUses, uses_count AS usesCount,
                expires_at AS expiresAt, revoked_at AS revokedAt, created_at AS createdAt
         FROM beta_invites ORDER BY created_at DESC LIMIT ?`
      )
      .all(limit) as Array<{
      id: string;
      invitedEmail: string | null;
      roleGrant: 'user' | 'tester';
      maxUses: number;
      usesCount: number;
      expiresAt: string;
      revokedAt: string | null;
      createdAt: string;
    }>;
  }

  revokeBetaInvite(inviteId: string): boolean {
    const res = this.db
      .prepare(`UPDATE beta_invites SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL`)
      .run(new Date().toISOString(), inviteId);
    return Number(res.changes) === 1;
  }

  // --- Phase 9 Privacy Self-Service (GDPR/CCPA Export & Account Deletion) ---

  exportUserData(userId: string): {
    exportedAt: string;
    user: {
      id: string;
      email: string;
      displayName: string;
      role: UserRole;
      createdAt: string;
    };
    devices: DeviceRecord[];
    trustLinks: Array<{
      id: string;
      hostDeviceId: string;
      clientDeviceId: string;
      allowClipboard: boolean;
      requireConfirmation: boolean;
      approvedAt: string;
    }>;
    sessions: SessionRecord[];
    recentAudits: Array<{
      id: string;
      actorType: string;
      actorId: string;
      eventType: string;
      targetId: string | null;
      outcome: string;
      metadataJson: string;
      createdAt: string;
    }>;
  } | null {
    const user = this.findUserById(userId);
    if (!user) return null;

    const devices = this.listDevicesByOwner(userId);
    const trustLinks = this.listTrustLinksForUser(userId);
    const sessions = this.listSessionsForUser(userId);
    const recentAudits = this.db
      .prepare(
        `SELECT id, actor_type AS actorType, actor_id AS actorId, event_type AS eventType,
                target_id AS targetId, outcome, metadata_json AS metadataJson, created_at AS createdAt
         FROM audit_logs
         WHERE actor_id = ?
         ORDER BY created_at DESC
         LIMIT 100`
      )
      .all(userId) as Array<{
      id: string;
      actorType: string;
      actorId: string;
      eventType: string;
      targetId: string | null;
      outcome: string;
      metadataJson: string;
      createdAt: string;
    }>;

    return {
      exportedAt: new Date().toISOString(),
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        createdAt: user.createdAt,
      },
      devices,
      trustLinks,
      sessions,
      recentAudits,
    };
  }

  deleteUserAccount(userId: string): { deleted: boolean; revokedDeviceIds: string[] } {
    const user = this.findUserById(userId);
    if (!user) {
      return { deleted: false, revokedDeviceIds: [] };
    }

    const ownedRows = this.db
      .prepare(`SELECT device_id FROM devices WHERE owner_user_id = ?`)
      .all(userId) as Array<{ device_id: string }>;
    const revokedDeviceIds = ownedRows.map((r) => r.device_id);

    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const deviceId of revokedDeviceIds) {
        this.revokeDevice(deviceId, userId, 'account_deleted');
        this.db
          .prepare(`UPDATE devices SET device_name = 'Deleted Device' WHERE device_id = ?`)
          .run(deviceId);
      }

      this.db
        .prepare(`UPDATE beta_invites SET invited_email = NULL WHERE LOWER(invited_email) = ?`)
        .run(user.email.toLowerCase());

      this.db.prepare(`DELETE FROM users WHERE id = ?`).run(userId);

      this.recordAudit({
        actorType: 'system',
        actorId: userId,
        eventType: 'account_deleted',
        targetId: userId,
        outcome: 'allowed',
        metadata: { revokedDeviceCount: revokedDeviceIds.length },
      });

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return { deleted: true, revokedDeviceIds };
  }

  revokeUserAccount(
    targetUserId: string,
    operatorUserId: string,
    reason: string
  ): { revoked: boolean; revokedDeviceIds: string[] } {
    const target = this.findUserById(targetUserId);
    if (!target) {
      return { revoked: false, revokedDeviceIds: [] };
    }

    const ownedRows = this.db
      .prepare(`SELECT device_id FROM devices WHERE owner_user_id = ? AND revoked_at IS NULL`)
      .all(targetUserId) as Array<{ device_id: string }>;
    const revokedDeviceIds = ownedRows.map((r) => r.device_id);
    const now = new Date().toISOString();

    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare(`UPDATE users SET disabled_at = ?, updated_at = ? WHERE id = ? AND disabled_at IS NULL`)
        .run(now, now, targetUserId);

      this.db
        .prepare(`UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`)
        .run(now, targetUserId);

      for (const deviceId of revokedDeviceIds) {
        this.revokeDevice(deviceId, operatorUserId, reason);
      }

      this.recordAudit({
        actorType: 'user',
        actorId: operatorUserId,
        eventType: 'admin_user_revoked',
        targetId: targetUserId,
        outcome: 'allowed',
        metadata: { revokedDeviceCount: revokedDeviceIds.length },
      });

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return { revoked: true, revokedDeviceIds };
  }
}
