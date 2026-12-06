# AnyRemote — Production Deployment, Hosting & Release Operations Plan

---

## 1. Infrastructure Topology & Domain Architecture

| Service | Hostname | Hosting Strategy | Purpose |
| :--- | :--- | :--- | :--- |
| **Official Website, Docs & Browser Client** | `anyremote.app` (`www.`) | Cloudflare Pages / Vercel / Static CDN | Zero-maintenance global TLS edge serving React + Vite SPA |
| **REST API & WSS Signaling** | `api.anyremote.app`, `signal.anyremote.app` | Managed Containers (Fly.io / Railway / AWS ECS) or Hardened Docker VM | Fastify 5 API + stateful WebSocket signaling hub |
| **PostgreSQL 16** | *(Private VPC / Internal)* | Managed Postgres (Neon / Supabase / RDS / Hetzner DB) | Accounts, devices, trust links, beta telemetry, releases |
| **Redis 7** | *(Private VPC / Internal)* | Managed Redis (Upstash / Elasticache / Private VM) | Presence heartbeats, nonces, rate limits, WSS pub/sub |
| **`coturn` STUN/TURN Node(s)** | `turn.anyremote.app` | Dedicated Low-Latency Linux VPS (Public IPv4 + IPv6) | STUN/TURN on UDP/TCP `3478` + `turns://` TLS on TCP `443` |
| **Binary Downloads CDN** | `dl.anyremote.app` | Cloudflare R2 / AWS S3 + CDN | Signed `.msi`/`.exe` installers, `.apk` builds, `.sha256` manifests |

*Note on Port `443` Separation:* Running `coturn` on its own dedicated public IP (`turn.anyremote.app:443`) avoids port collisions with HTTPS web APIs (`api.anyremote.app:443`).

---

## 2. Estimated Monthly Infrastructure Costs

### Stage 1: Initial Public Beta (Hundreds of Concurrent Testers, Single Region)
- **Website & Docs CDN (Cloudflare Pages):** `$0 / mo` (free commercial/pro tier up to generous bandwidth).
- **Downloads Object Storage (Cloudflare R2 + CDN):** `~$0–$5 / mo` (zero egress fees on R2).
- **Backend Fastify + PostgreSQL + Redis (e.g. 2 vCPU / 4 GB VPS or Managed App + DB):** `~$20–$45 / mo`.
- **Single-Region `coturn` VPS (2 vCPU / 2 GB RAM, 20 TB bandwidth cap):** `~$6–$15 / mo` (Hetzner / DigitalOcean / Lightsail; remember most P2P sessions bypass TURN entirely via STUN!).
- **Observability (Grafana Cloud / BetterStack free tier + Certbot TLS):** `$0 / mo`.
- **Total Stage 1 Estimate:** **`~$26–$65 / month`**.

### Stage 2: Scaled Multi-Region Beta (Heavy Cellular / CGNAT Relay Traffic)
- Because `1080p` relayed video at `4–8 Mbps` consumes ~`1.8–3.6 GB/hour` whenever symmetric NAT prevents direct P2P:
  - Add regional `coturn` edge nodes (e.g., US-East, EU-Central, AP-South) at `~$15–$25 / node / mo` + monitor egress caps closely (`coturn` `max-bps` enforces safe per-session ceilings!).
  - Managed HA PostgreSQL + Multi-replica Fastify + Redis: `~$100–$250 / mo`.
- **Total Stage 2 Estimate:** **`~$150–$350+ / month`** (primarily governed by TURN relay egress %).

---

## 3. Environment Variable Configuration (Strict Zero-Secret Frontend)

### Frontend (`website/` — Public Build Variables Only)
```env
VITE_API_BASE_URL=https://api.anyremote.app/api/v1
VITE_SIGNALING_WSS_URL=wss://signal.anyremote.app/ws
VITE_APP_CHANNEL=beta
```
*(No JWT secrets, TURN static keys, DB passwords, or private signing keys anywhere in `VITE_*`!)*

### Backend (`signaling-server/` — Server Vault / Runtime Secrets Only)
```env
NODE_ENV=production
PORT=8080
PUBLIC_WEB_ORIGIN=https://anyremote.app
DATABASE_URL=postgresql://...
REDIS_URL=redis://...
JWT_PRIVATE_KEY_PEM=...
JWT_PUBLIC_KEY_PEM=...
REFRESH_COOKIE_SECRET=...
TURN_REALM=turn.anyremote.app
TURN_SHARED_SECRET=...               # Matches coturn static-auth-secret (never exposed to browser)
TURN_URIS=stun:turn.anyremote.app:3478,turn:turn.anyremote.app:3478?transport=udp,turns:turn.anyremote.app:443?transport=tcp
FEATURE_PUBLIC_REMOTE_CONNECT=false  # Keep FALSE until Security Gate passes!
```

---

## 4. HTTPS, Domain & Reverse Proxy Readiness
- **TLS Termination:** TLS 1.2/1.3 mandatory across `anyremote.app`, `api.anyremote.app`, `signal.anyremote.app`, `dl.anyremote.app` (Cloudflare Strict SSL + automated Let's Encrypt on `turn.anyremote.app` for `turns:` TCP `443`).
- **Security Headers:** `Strict-Transport-Security: max-age=31536000; includeSubDomains`, strict `Content-Security-Policy` (`connect-src 'self' https://api.anyremote.app wss://signal.anyremote.app`), `X-Frame-Options: DENY`, `Permissions-Policy`.
- **WebSocket Upgrade Support:** Nginx/Caddy/Cloudflare proxy timeouts tuned (`proxy_read_timeout 3600s` + app-level 20s WebSocket ping/pong keepalive matching `SignalingClient.cs`).

---

## 5. Verified Release & Download Distribution Pipeline

**Strict Rule:** Never publish untested or unverified EXEs/APKs to `/downloads`.
1. **Windows Packaging (`host-windows/`):**
   - Build self-contained/framework-dependent release via WiX Toolset v4 (`.msi`) or Inno Setup (`.exe`) bundling `AnyRemote.TrayApp`, `VC++`/`.NET 10` prerequisite check, and Start Menu/firewall helper guidance.
   - Sign installer & binaries with an Authenticode code-signing certificate (preventing SmartScreen false warnings).
   - Run automated Windows smoke suite (`dotnet test` + `LiveVerify`).
2. **Android Packaging (`mobile-client/`):**
   - Build signed release `.apk` / `.aab` using a dedicated release keystore stored in CI/CD Secrets (never committed to git!).
   - Complete physical Android device test checklist on target hardware.
3. **Publication Gate:**
   - Upload signed artifacts + `.sha256` files to `dl.anyremote.app` (R2/S3).
   - Register release metadata in PostgreSQL `app_releases` with `is_verified = FALSE, is_published = FALSE`.
   - Only after manual QA & SHA-256 verification match, toggle `is_verified = TRUE, is_published = TRUE` so `/downloads` exposes the release.

---

## 6. Monitoring & Operations
- **Structured JSON Logs (`pino`):** Redacts Authorization headers, cookies, tokens, and user IPs.
- **Health Checks:** `/healthz` (process), `/readyz` (PostgreSQL `SELECT 1` + Redis `PING` + active WSS count).
- **Metrics (Prometheus `/metrics` scraped internally):** Active WSS hosts/clients, pairing rate, signaling latency, TURN credential mint rate, 4xx/5xx error spikes, and DB pool saturation.
- **Automated Backups:** Daily encrypted PostgreSQL snapshots (`pg_dump` / managed PITR) with monthly restore drills.
