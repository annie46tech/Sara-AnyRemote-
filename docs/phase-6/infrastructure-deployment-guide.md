# Sara (AnyRemote) — Infrastructure & Deployment Guide

**Target Topology:** Split Vercel Edge Frontends (`website/`, `browser-client/`) + Dockerized VPS Backend (`signaling-server/` + `coturn`)  
**Phase Status:** Templates & configs verified locally; **no live VPS, domain, or Coturn server provisioned yet (requires approval)**.

---

## 1. Domain & Subdomain Plan

| DNS Record | Target | Proxy / TLS | Application |
| --- | --- | --- | --- |
| `www.<domain>` | Vercel | Vercel Managed TLS + HSTS preload | `website/` (Official portal & downloads) |
| `app.<domain>` | Vercel | Vercel Managed TLS (`connect-src 'self' https: wss:`) | `browser-client/` (Sara Web Console) |
| `signal.<domain>` | VPS IPv4/IPv6 | Caddy / Nginx reverse proxy (`443 -> 127.0.0.1:8787`, WS Upgrade enabled) | `signaling-server/` (`/api/v1/*`, `/ws`, `/v1/ws`) |
| `turn.<domain>` | VPS IPv4 (no HTTP proxy) | Direct Coturn TLS/UDP (`3478/udp+tcp`, `5349/tcp`) | `infra/coturn/turnserver.conf` |

---

## 2. Signaling Server Container Deployment (`signaling-server/`)

1. **Docker Build & Runtime (`signaling-server/Dockerfile`):**
   - Multi-stage `node:22-alpine` build running `tsc -p tsconfig.json` + `npm prune --omit=dev`.
   - Executes as non-root user `node`, mounting persistent storage at `/data` (`SARA_DB_PATH=/data/sara-signaling.sqlite`).
   - Built-in container `HEALTHCHECK` probes `GET /api/v1/health` every `30s`.
2. **Required Production Environment Variables (`infra/.env.example`, `signaling-server/.env.example`):**
   - `NODE_ENV=production`
   - `HOST=0.0.0.0`, `PORT=8787`
   - `SARA_JWT_SECRET` (minimum `32` chars CSPRNG; startup fails fast if omitted in production)
   - `SARA_CORS_ORIGINS=https://app.<domain>,https://www.<domain>` (also enforced by WebSocket `Origin` guard!)
   - `SARA_ICE_MODE=turn_ephemeral`
   - `SARA_STUN_URLS=stun:turn.<domain>:3478`
   - `SARA_TURN_URLS=turns:turn.<domain>:5349?transport=tcp,turn:turn.<domain>:3478?transport=udp`
   - `SARA_TURN_SHARED_SECRET` (synchronized with Coturn `static-auth-secret`)
   - `SARA_TURN_TTL_SECONDS=300`

---

## 3. Coturn Relay Setup (`infra/coturn/turnserver.conf`)

- **Listening Ports:** `3478` UDP/TCP (STUN + plain TURN) and `5349` TCP (TURNS over TLS 1.2+ with modern ECDHE AES-GCM / ChaCha20 ciphers).
- **Relay UDP Ephemeral Range:** Firewall must open `49152–49652/udp` inbound/outbound plus `3478/udp+tcp` and `5349/tcp`.
- **SSRF & Quota Hardening:** Template pre-configures `no-loopback-peers`, `no-multicast-peers`, `no-cli`, RFC 1918 / `169.254.0.0/16` / CGNAT `denied-peer-ip` rules, `user-quota=12`, `total-quota=200`, and `max-bps=3145728`.
- **Secret Rotation:** Coturn supports dual-secret rotation windows without disconnecting active clients; `SARA_TURN_TTL_SECONDS=300` bounds credential lifetime to 5 minutes.

---

## 4. Vercel Frontends (`website/` & `browser-client/`)

1. **`website/vercel.json`:**
   - SPA rewrite `/(.*) -> /index.html`.
   - Security headers: Strict CSP (`connect-src 'self'`), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`.
   - Live Staging URL already active: `https://sara-anyremote-site.vercel.app`.
   - Optional env vars prior to GA: `VITE_WEB_APP_URL`, `VITE_WINDOWS_DOWNLOAD_URL`, `VITE_ANDROID_DOWNLOAD_URL`.
2. **`browser-client/vercel.json`:**
   - SPA rewrite `/(.*) -> /index.html`.
   - CSP permits HTTPS API and WSS signaling (`connect-src 'self' https: wss:`), fullscreen, and clipboard-read/write permissions scoped cleanly to `'self'`.
   - Required env vars at deploy:
     - `VITE_SARA_ENV=production`
     - `VITE_SARA_API_BASE_URL=https://signal.<domain>`
     - `VITE_SARA_SIGNALING_WS_URL=wss://signal.<domain>/ws`
     - `VITE_SARA_STUN_URLS=stun:turn.<domain>:3478`

---

## 5. Monitoring & Alerting Hooks

- **Health Probe:** `GET /api/v1/health` (unauthenticated, rate-limit exempted, returns DB readiness, active WS connections, active sessions, uptime).
- **Operator Telemetry:** `GET /api/v1/metrics` and `GET /api/v1/audit-logs` (restricted to `developer` and `admin` roles).
- **Recommended Alerts:** Health endpoint non-200 (`> 1 min`), Disk usage `> 80%` on `/data`, `ws_auth_bad_signature` / `ws_rate_limited` spike, and Coturn TLS certificate expiry `< 14 days`.
