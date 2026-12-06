# Sara (AnyRemote) — Private Beta Operations Runbook

---

## 1. Daily Operator Health & Metrics Checks

- **Liveness Check (`GET /api/v1/health`):** Confirm `status: "ok"`, `database: "ok"`, `registrationMode: "invite_only"`, and expected `onlineDevices`.
- **Operator Telemetry (`GET /api/v1/metrics` with `admin`/`developer` JWT):**
  Monitor:
  - `totalUsers`, `registeredDevices`, `onlineDevices`, `activeSessions`
  - `authFailuresTotal`, `inviteRejectionsTotal`, `pairingFailuresTotal`, `webrtcFailuresTotal`, `rateLimitRejectionsTotal`
  - `wsConnectionsTotal`, `wsDisconnectsTotal`, `wsHeartbeatTimeoutsTotal`
  - `turnCredentialsMintedTotal`
  - `processMemoryRssMb`, `processHeapUsedMb`, `processCpuUserMs`, `processCpuSystemMs`
- **Audit Log Review (`GET /api/v1/audit-logs`):** Review recent `ws_auth_bad_signature`, `invite_rejected`, `ws_rate_limited`, `unauthorized_session_offer`, and `device_revoked` entries.
- **Retention & Log Hygiene:** Server automatically purges expired `replay_nonces` and non-approved `pairing_requests > 24h` every 60s. Caddy access logs and Fastify stdout logs retain max 14–30 days on operator host with `authorization`/`cookie` headers redacted.

---

## 2. Issuing & Revoking Pilot Invites

- **Mint Single-Use Email-Bound Invite:**
  `POST /api/v1/beta-invites` with `{ "invitedEmail": "tester@domain", "roleGrant": "tester", "maxUses": 1, "expiresInHours": 72 }`. Deliver the returned `inviteCode` once over an encrypted channel to the tester.
- **Revoke Unused Invite:** `POST /api/v1/beta-invites/:inviteId/revoke`.
- **Emergency Compromised Tester Cutoff:** Call `POST /api/v1/devices/:deviceId/revoke` (closes active WebSocket immediately with `4003` and rejects reconnects) or disable user account in SQLite if full account compromise occurred.

---

## 3. Backup, Restart & Disaster Recovery

1. **Automated Backup (`infra/scripts/backup-sqlite.sh`):** Schedule hourly + pre-deploy execution storing encrypted snapshots off-box (`14`-day retention).
2. **Signaling Server Restart Recovery:** On restart, connected Windows Hosts (`SignalingClient.cs` exponential jittered backoff `1s–30s`) automatically reconnect, re-authenticate Ed25519 challenge-response, and resume presence while SQLite preserves all `users`, `devices`, `device_trust_links`, `device_revocations`, `beta_invites`, and `replay_nonces`.
3. **Database Rollback:** Stop `sara-signaling`, quarantine `.sqlite*` (`-wal`/`-shm`), copy verified snapshot into `/data/sara-signaling.sqlite`, restart container, verify `/api/v1/health`.
