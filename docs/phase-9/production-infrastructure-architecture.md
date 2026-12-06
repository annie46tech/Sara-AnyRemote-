# Sara (AnyRemote) — External Pilot Production Infrastructure Architecture

**Phase:** 9 — External Pilot Enablement & Production Infrastructure  
**Status:** Staging/Production Templates Staged (`infra/`); **Pending Paid Provisioning Approval**

---

## 1. Topology Overview

```text
  [Vercel Global Edge CDN (₹0/mo)]
    ├── website/       -> https://sara-anyremote-site.vercel.app
    └── browser-client -> https://app.<approved-domain>  (or Vercel preview domain)
                               │
                               │ HTTPS / WSS (TLS 1.2/1.3) + TURN-TLS (5349) + UDP STUN/TURN (3478, 49152-49652)
                               ▼
  ┌─────────────── Approved Linux VPS (Ubuntu LTS + UFW Firewall) ───────────────┐
  │                                                                              │
  │  [Caddy v2 Reverse Proxy]  (Public Ports :80 ACME, :443 HTTPS/WSS)           │
  │    ├── Terminates Let's Encrypt TLS, enforces HSTS / XFO:DENY / nosniff      │
  │    └── Reverse proxies -> 127.0.0.1:8787 (loopback only; 8787 blocked public)│
  │                                                                              │
  │  [Docker Compose Stack — infra/docker-compose.yml]                           │
  │    ├── Container 1: sara-signaling (Node 22 Alpine, Fastify + node:sqlite)   │
  │    │     ├── Port: 127.0.0.1:8787:8787                                       │
  │    │     ├── Volume: sara_sqlite_data -> /data/sara-signaling.sqlite (WAL)   │
  │    │     └── Registration: SARA_REGISTRATION_MODE=invite_only                │
  │    │                                                                         │
  │    └── Container 2: coturn (coturn/coturn:4.6-alpine, network_mode: host)    │
  │          ├── UDP/TCP :3478 (STUN/TURN), TLS :5349 (TURNS), UDP 49152-49652   │
  │          ├── Auth: Time-limited HMAC-SHA1 (`use-auth-secret`, TTL 300s)      │
  │          └── Security: no-loopback-peers, RFC1918/metadata IPs denied        │
  └──────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Staged Infrastructure Templates (`infra/`)

All production templates reside in version-controlled `infra/` with **zero committed secrets**:

| File | Purpose | Key Security Controls |
| :--- | :--- | :--- |
| [infra/docker-compose.yml](file:///G:/Anydesk/infra/docker-compose.yml) | Orchestrates `sara-signaling` + `coturn` containers | Binds signaling strictly to `127.0.0.1:8787`; mounts persistent `sara_sqlite_data:/data`; healthchecks `/api/v1/health`. |
| [infra/caddy/Caddyfile](file:///G:/Anydesk/infra/caddy/Caddyfile) | Automatic Let's Encrypt HTTPS + WebSocket reverse proxy | Enforces `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, strips `Server` header. |
| [infra/coturn/turnserver.conf](file:///G:/Anydesk/infra/coturn/turnserver.conf) | Ephemeral TURN/TURNS relay template | Uses `lt-cred-mech` + `use-auth-secret` (`static-auth-secret=${TURN_SHARED_SECRET}`); disables TLS 1.0/1.1; blocks RFC1918, `127.0.0.0/8`, `169.254.0.0/16` SSRF targets; caps `user-quota=12`, `max-bps=3145728`. |
| [infra/scripts/setup-ufw-firewall.sh](file:///G:/Anydesk/infra/scripts/setup-ufw-firewall.sh) | Host UFW firewall hardening script | Default deny incoming; allows `22/tcp`, `80/tcp`, `443/tcp`, `3478/tcp+udp`, `5349/tcp`, `49152:49652/udp`; **explicitly `ufw deny 8787/tcp`**. |
| [infra/scripts/backup-sqlite.sh](file:///G:/Anydesk/infra/scripts/backup-sqlite.sh) | Hot WAL SQLite snapshot & retention script | Runs online `.backup`, verifies `PRAGMA integrity_check == ok`, sets `chmod 600`, rotates files older than `14` days. |
| [infra/scripts/restore-sqlite.sh](file:///G:/Anydesk/infra/scripts/restore-sqlite.sh) | Disaster-recovery restore procedure | Validates `PRAGMA integrity_check` before touching live DB; quarantines old DB/`-wal`/`-shm` into timestamped directory cleanly. |
| [infra/.env.example](file:///G:/Anydesk/infra/.env.example) | Runtime variable template | Documents required secrets (`SARA_JWT_SECRET`, `TURN_SHARED_SECRET`, `SARA_CORS_ORIGINS`, `TURN_REALM`). |

---

## 3. Domain, DNS & TLS Requirements

Before provisioning:
1. **Approved Subdomains:**
   - `signal.<approved-domain>` → `A` record pointing to VPS static public IPv4 (no orange-cloud HTTP proxy in front if sharing with WebSockets/direct endpoints, or keep DNS-only for clean Caddy ACME + WSS).
   - `turn.<approved-domain>` → `A` record pointing to the same VPS public IPv4 (**strictly DNS-only / unproxied**, because Coturn UDP/TLS 3478/5349 cannot sit behind an HTTP reverse proxy).
   - `app.<approved-domain>` (or Vercel custom/vercel.app domain) → `browser-client/` SPA hosted on Vercel, listed inside `SARA_CORS_ORIGINS`.
2. **TLS Certificate Lifecycle:**
   - Caddy obtains and auto-renews TLS certificates for `{$SIGNAL_DOMAIN}` via port `80`/`443`.
   - Coturn `tls-listening-port=5349` reads `/etc/coturn/certs/{fullchain,privkey}.pem` (provisioned via Certbot standalone/DNS hook or synced read-only from Caddy/ACME storage with reload hook).

---

## 4. Network & Secret Hygiene Guarantees

- **Zero hardcoded TURN secrets in clients:** Windows Host, Android Client, and Browser Client never store `TURN_SHARED_SECRET`. Instead, `POST /api/v1/sessions/ice-config` returns 300-second HMAC-SHA1 credentials (`<expiryUnix>:<deviceId>`).
- **Private Beta Default:** `SARA_REGISTRATION_MODE` defaults to `invite_only`, blocking public signups until the operator explicitly distributes an individual expiring `sara-beta-...` invite code.
- **Origin Protection:** Browser WebSocket upgrades without matching `SARA_CORS_ORIGINS` are rejected (`403` / WS `4003`), while native Windows/Android clients (which omit browser `Origin`) authenticate directly via Ed25519 challenge-response.
