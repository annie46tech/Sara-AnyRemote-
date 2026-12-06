# Sara (AnyRemote) — Monitoring, Metrics & Backup Operations

## 1. Exposed Monitoring Endpoints (`signaling-server/`)

All operational observability endpoints require Bearer JWT with role `developer` or `admin` (`403 Forbidden` otherwise):

- **`GET /api/v1/health` & `GET /health`:** Public liveness check reporting uptime, `onlineDevices`, and `activeSessions`.
- **`GET /api/v1/metrics`:** Reports `httpRequestsTotal`, `authFailuresTotal`, `rateLimitRejectionsTotal`, `wsConnectionsTotal`, `wsDisconnectsTotal`, `wsHeartbeatTimeoutsTotal`, `sessionsCreatedTotal`, `sessionsRejectedTotal`, and `turnCredentialsMintedTotal`.
- **`GET /api/v1/audit-logs`:** Returns the 50 most recent sanitized security audit events (`eventType`, `actorType`, `actorId`, `targetId`, `outcome`, `createdAt`). Never stores passwords, JWTs, signatures, or SDP payloads.
- **Structured Logging:** Pino logger automatically redacts `req.headers.authorization` and `req.headers.cookie`.

---

## 2. Coturn Monitoring & Bandwidth Controls

- `infra/coturn/turnserver.conf` enables `simple-log` to `stdout`, caps individual user allocations (`user-quota=12`), total relay allocations (`total-quota=200`), and per-allocation bitrate (`max-bps=3145728`).
- Operators monitor container logs (`docker compose logs coturn`) alongside `turnCredentialsMintedTotal` spikes for anomalous relay abuse.

---

## 3. Backup & Disaster Recovery

1. **SQLite Hot Backup (`sara-signaling.sqlite`):**
   ```sh
   sqlite3 /data/sara-signaling.sqlite ".backup /backups/sara-$(date +%F).sqlite"
   ```
   Schedule hourly or daily snapshots on the Fly.io / VPS volume (`infra/fly.toml` / `docker-compose.yml`).
2. **Recovery Validation:** Restoring `/data/sara-signaling.sqlite` immediately restores user accounts, registered device public keys, trust links, and revocation history cleanly without forcing healthy devices to re-pair.
3. **Emergency Secret Rotation:** Rotate `SARA_JWT_SECRET` (invalidates active 15m access tokens) and `SARA_TURN_SHARED_SECRET` (invalidates future Coturn allocations after <=300s TTL overlap).
