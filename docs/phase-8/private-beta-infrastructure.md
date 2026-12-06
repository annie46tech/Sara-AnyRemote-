# Sara (AnyRemote) — Private Beta Staging Infrastructure Specification

**Provisioning Status:** Deployment templates, reverse proxy config, Coturn hardening, backup automation, and health checks are **prepared and verified locally**. **No live cloud VPS, TLS cert, domain, or Coturn instance has been purchased or deployed without explicit approval.**

---

## 1. Deployment Artifacts Inventory

| Layer | Artifact Path | Purpose | Deployment State |
| --- | --- | --- | --- |
| **Container Runtime** | `signaling-server/Dockerfile` | Non-root `node:22-alpine` runtime on `:8787`, `/data` volume, `HEALTHCHECK` | **Built & verified locally (`tsc` + tests pass)** |
| **Orchestration Stack** | `infra/docker-compose.yml` | Runs `sara-signaling` (`invite_only` default) + `coturn` host network | **Template Ready (not provisioned)** |
| **TLS / WSS Reverse Proxy** | `infra/caddy/Caddyfile` | Auto-TLS 1.2/1.3 for `signal.<domain>` with HSTS, XFO `DENY`, `nosniff`, WS proxy -> `127.0.0.1:8787` | **Template Ready (not provisioned)** |
| **STUN / TURN Relay** | `infra/coturn/turnserver.conf` | Ports `3478` (`udp/tcp`), `5349` (`turns`), relay `49152–49652`, HMAC-SHA1 ephemeral creds, RFC 1918 & `169.254.0.0/16` SSRF denials, `user-quota=12`, `total-quota=200` | **Template Ready (not provisioned)** |
| **SQLite Hot Backup** | `infra/scripts/backup-sqlite.sh` | Online WAL backup via `sqlite3 .backup` or `node:sqlite backup()` + `PRAGMA integrity_check` + `14`-day retention | **Script Ready (`DatabaseStore.backupTo` Vitest verified)** |
| **Environment Template** | `infra/.env.example`, `signaling-server/.env.example` | Configures `SARA_JWT_SECRET`, `SARA_REGISTRATION_MODE=invite_only`, `SARA_CORS_ORIGINS`, `TURN_SHARED_SECRET` (unpopulated) | **Verified Clean (no secrets)** |
| **Edge Static Frontends** | `website/vercel.json`, `browser-client/vercel.json` | Vercel CSP/HSTS/SPA routing (`website` live at `https://sara-anyremote-site.vercel.app`; `browser-client` held unlinked until backend URL ready) | **Website Live (`9/9` HTTP 200); Console Ready** |

---

## 2. Rate Limits, Quotas & Health Checks

- **REST Rate Limit:** `100` reqs / `60s` (`429 RATE_LIMITED`); `/health` and `/api/v1/health` exempt for probes.
- **WebSocket Safeguards:** `maxPayload = 65536` bytes, `10s` auth challenge timeout (`4001`), `45s` heartbeat timeout (`4008`), `60` msgs / `10s` WS rate limit (`4029` kick above burst), strict `Origin` header validation (`HTTP 403 ORIGIN_FORBIDDEN`).
- **Ephemeral TURN TTL:** `300` seconds (`5 min`) HMAC-SHA1 tokens minted per WebRTC session; dual-secret Coturn rotation documented in `turnserver.conf`.
- **Health Output:** `/api/v1/health` checks live SQLite integrity (`database: 'ok'`), exposes `registrationMode: 'invite_only'`, uptime, active online devices, and active sessions.
