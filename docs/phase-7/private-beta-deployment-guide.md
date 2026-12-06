# Sara (AnyRemote) — Private Beta Deployment & Operations Guide (`0.2.0-rc.1`)

> **Scope:** Authoritative configuration template for standing up a controlled private beta environment once VPS/domain provisioning is approved. **No live VPS or Coturn infrastructure has been purchased or deployed yet.**

---

## 1. Beta Topology & DNS Targets

- `app.<domain>` -> `browser-client/` static SPA on Vercel (`browser-client/vercel.json`)
- `www.<domain>` -> `website/` portal on Vercel (`website/vercel.json`)
- `signal.<domain>` -> `signaling-server/` Docker container behind TLS reverse proxy (`443 -> 127.0.0.1:8787`, WebSocket Upgrade enabled)
- `turn.<domain>` -> Coturn (`infra/coturn/turnserver.conf`) on Linux VPS (`3478/udp+tcp`, `5349/tcp` TLS, UDP relay `49152–49652`)

---

## 2. Signaling Server Environment & Resource Limits

| Variable | Recommended Private Beta Value | Enforcement Note |
| --- | --- | --- |
| `NODE_ENV` | `production` | Refuses boot if `SARA_JWT_SECRET < 32` chars |
| `HOST` / `PORT` | `0.0.0.0` / `8787` | Internal Docker bridge; terminate TLS at Caddy/Nginx |
| `SARA_DB_PATH` | `/data/sara-signaling.sqlite` | Persistent Docker volume owned by UID `node` (`WAL` mode) |
| `SARA_CORS_ORIGINS` | `https://app.<domain>,https://www.<domain>` | Controls **both** HTTP CORS and WebSocket `Origin` allowlist |
| `SARA_ICE_MODE` | `turn_ephemeral` | Mints 300s HMAC-SHA1 TURN creds matching Coturn |
| `SARA_TURN_URLS` | `turns:turn.<domain>:5349?transport=tcp,turn:turn.<domain>:3478?transport=udp` | Matches Coturn listener ports |
| `SARA_WS_AUTH_TIMEOUT_MS` | `10000` | Drops unauthenticated WS sockets (`4001`) |
| `SARA_WS_HEARTBEAT_TIMEOUT_MS` | `45000` | Reclaims dead NAT sockets (`4008`) |
| `SARA_WS_RATE_LIMIT_MAX` | `60` msgs / `10000 ms` | Disconnects flooding clients (`4029`) above `2x` limit |
| `SARA_REST_RATE_LIMIT_MAX` | `100` reqs / `60000 ms` | Protects auth & pairing endpoints; `/health` exempt |
| Coturn Quotas | `user-quota=12`, `total-quota=200`, `max-bps=3145728` | Caps relay abuse & blocks RFC 1918 / `169.254.0.0/16` SSRF |

---

## 3. Database Persistence, Backups & Rollback

1. **Hot Backups:** Invoke `DatabaseStore.backupTo(dest)` (built on `node:sqlite backup()`) every 15–60 minutes + prior to every container rollout. Replicate encrypted snapshots off-host.
2. **Rollback Steps:**
   - Stop `sara-signaling` container cleanly.
   - Move current `/data/sara-signaling.sqlite*` (`.sqlite`, `-wal`, `-shm`) to `/data/quarantine-<ts>/`.
   - Restore verified pre-upgrade snapshot to `/data/sara-signaling.sqlite` (`chmod 0600`).
   - Redeploy previous image tag and verify `GET /api/v1/health` returns `200 OK` and `version` / `onlineDevices`.

---

## 4. Logging & Monitoring Checklist

- Fastify JSON logs automatically redact `req.headers.authorization` and `req.headers.cookie`.
- Scrape or alert on `GET /api/v1/health` (`200`), `GET /api/v1/metrics` (`wsConnectionsTotal`, `authFailuresTotal`, `rateLimitRejectionsTotal`, `sessionsRejectedTotal`), and disk utilization (`< 80%`).
