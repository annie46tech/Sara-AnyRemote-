# Sara (AnyRemote) — Private & External Beta Operator Guide

**Phase:** 9 — External Pilot Enablement & Production Infrastructure  
**Applies To:** `signaling-server` (`SARA_REGISTRATION_MODE=invite_only`) + `infra/`

> **Pre-Provisioning Notice:** Zero external tester invites have been generated or sent in Phase 9. Execute this runbook only **after** cloud VPS deployment and `WAN-01`..`WAN-05` staging validation are explicitly approved and passing.

---

## 1. Environment & Secret Bootstrapping (Once Approved)

1. Copy [infra/.env.example](file:///G:/Anydesk/infra/.env.example) to `/opt/sara/infra/.env` on the approved VPS (`chmod 600 .env`, **never commit**):
   - Generate `SARA_JWT_SECRET` via `openssl rand -hex 32`
   - Generate `TURN_SHARED_SECRET` via `openssl rand -hex 32`
   - Set `SARA_REGISTRATION_MODE=invite_only`
   - Set `SARA_CORS_ORIGINS=https://app.<domain>,https://sara-anyremote-site.vercel.app`
2. Apply host firewall ([infra/scripts/setup-ufw-firewall.sh](file:///G:/Anydesk/infra/scripts/setup-ufw-firewall.sh)):
   - Allows `22/tcp`, `80/tcp`, `443/tcp`, `3478/tcp+udp`, `5349/tcp`, `49152:49652/udp`.
   - **Denies `8787/tcp`** publicly so Caddy TLS terminates all external HTTP/WSS traffic.
3. Configure Caddy TLS ([infra/caddy/Caddyfile](file:///G:/Anydesk/infra/caddy/Caddyfile)) for `signal.<domain>` and launch containers:
   ```bash
   docker compose -f infra/docker-compose.yml up -d --build
   curl -fsS https://signal.<domain>/api/v1/health
   ```

---

## 2. Managing Invite-Only Access Control

Signaling defaults to `SARA_REGISTRATION_MODE=invite_only`: **uninvited `POST /api/v1/auth/register` requests fail with `403 INVITE_REQUIRED`.**

1. **Create First Operator Admin Account (Temporarily):**
   - Mint initial operator invite directly or run bootstrapping step during private maintenance window, promote role to `admin` in SQLite (`UPDATE users SET role = 'admin' WHERE email = '...';`), then verify `/api/v1/metrics` returns `200`.
2. **Generate Single-Use Email-Bound Beta Invites:**
   ```bash
   curl -sS -X POST https://signal.<domain>/api/v1/beta-invites \
     -H "Authorization: Bearer $ADMIN_JWT" \
     -H "Content-Type: application/json" \
     -d '{"invitedEmail":"tester1@example.com","roleGrant":"tester","maxUses":1,"expiresInHours":72}'
   ```
   - Deliver the returned `inviteCode` (`sara-beta-...`) directly to that tester via encrypted channel.
   - Only SHA-256 digests (`code_hash`) are stored in `beta_invites`; plaintext invite codes are never persisted.
3. **List & Revoke Unused / Compromised Invites:**
   ```bash
   curl -sS https://signal.<domain>/api/v1/beta-invites -H "Authorization: Bearer $ADMIN_JWT"
   curl -sS -X POST https://signal.<domain>/api/v1/beta-invites/<INVITE_ID>/revoke -H "Authorization: Bearer $ADMIN_JWT"
   ```

---

## 3. Incident Response & Emergency Cutoff Playbook

| Scenario | Immediate Action | Expected Verification |
| :--- | :--- | :--- |
| **Compromised Client / Stolen Phone** | User clicks **Revoke Device** in Browser Settings / Windows Host, OR operator/owner calls `POST /api/v1/devices/:deviceId/revoke` | Signaling immediately closes live WebSocket (`4003 Device revoked`), revokes trust links, terminates active session record, and permanently rejects future registrations/connections for that `deviceId`. |
| **Account Compromised / Deletion Request** | User invokes self-service `DELETE /api/v1/auth/account` (`{ "password": "..." }`) in verified session, or operator disables account | Owned devices are revoked (`4003` WS cutoff), `users` & `user_sessions` erased, `device_revocations` tombstone retained. |
| **Coturn Egress Abuse / Quota Exhaustion** | Inspect `docker compose logs coturn` and `/api/v1/metrics` (`iceConfigRequestsTotal`, `wsConnectionsCurrent`) | Reduce `TURN_TTL_SECONDS`, rotate `TURN_SHARED_SECRET`, or tighten `user-quota`/`max-bps` inside [infra/coturn/turnserver.conf](file:///G:/Anydesk/infra/coturn/turnserver.conf). |
| **Signaling Abuse / Brute Force** | Check `rateLimitRejectionsTotal` & `inviteRejectionsTotal` via `GET /api/v1/metrics` + `GET /api/v1/audit-logs` | Block offending IP at Caddy / UFW (`ufw insert 1 deny from <IP>`) without restarting active peer sessions if unaffected. |

---

## 4. Automated Backups, Disaster Recovery & Health Monitoring

- **Cron Hot Backups (Hourly or Daily via Host Cron):**
  Execute [infra/scripts/backup-sqlite.sh](file:///G:/Anydesk/infra/scripts/backup-sqlite.sh) using online SQLite WAL backup (`PRAGMA integrity_check == ok`, `chmod 600`, `14`-day local retention + encrypted offsite copy).
- **Restore Procedure:**
  1. Stop `sara-signaling`: `docker compose -f infra/docker-compose.yml stop sara-signaling`
  2. Run [infra/scripts/restore-sqlite.sh](file:///G:/Anydesk/infra/scripts/restore-sqlite.sh) `<snapshot.sqlite>` (verifies `PRAGMA integrity_check`, quarantines damaged DB/`-wal`/`-shm` cleanly).
  3. Restart `sara-signaling`: `docker compose -f infra/docker-compose.yml start sara-signaling` and confirm `GET /api/v1/health` reports `"database": "ok"`.
- **Telemetry Endpoints (Operator/Developer Roles Only):**
  - `GET /api/v1/metrics`: reports `onlineDevices`, `activeSessions`, `totalUsers`, `totalRegisteredDevices`, `wsConnectionsCurrent`, `authFailuresTotal`, `rateLimitRejectionsTotal`, `inviteRejectionsTotal`, `iceConfigRequestsTotal`, `processMemoryRssMb`, `databaseOk`.
  - `GET /api/v1/audit-logs`: returns non-sensitive security audit stream (no passwords, JWTs, TURN secrets, or SDP content).
