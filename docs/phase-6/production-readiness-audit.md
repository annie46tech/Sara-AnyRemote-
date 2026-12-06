# Sara (AnyRemote) — Production Readiness Audit

**Version Audited:** `0.2.0-beta.1`  
**Branch:** `feature/phase-6-public-release`  
**Recommendation:** **CONDITIONALLY READY FOR STAGING / CLOSED BETA — HOLD UNRESTRICTED PUBLIC ROLLOUT** until the 4 explicit launch blockers in Section 4 are resolved.

---

## 1. Component Readiness Scorecard

| Component | Technical Readiness | Security Posture | Deployment Config Ready? | Blocking Gaps |
| --- | --- | --- | --- | --- |
| **`website/`** (`www`) | **Ready** — Live on Vercel (`https://sara-anyremote-site.vercel.app`), `9/9` routes `200`, `7/7` tests | **Strong** — HSTS preload, strict `CSP`, `X-Frame-Options: DENY`, `0` prod `npm` vulns | Yes (`website/vercel.json`) | Point `VITE_WEB_APP_URL` & download URLs once `app`/`signal` go live |
| **`browser-client/`** (`app`) | **Ready (Chromium Verified)** — Real Windows Host ↔ Browser WebRTC `1728x1080` verified, `6/6` tests + live E2E | **Strong** — Memory-only tokens, `wss://` enforced in prod, HPKE + DTLS verified | Yes (`browser-client/vercel.json`) | Multi-browser testing (Firefox, Safari/WebKit) unexecuted locally |
| **`signaling-server/`** (`signal` / `api`) | **Ready for Staging/VPS** — `12/12` Vitest tests, WAL SQLite live backup/restore, `Dockerfile`, `/api/v1/health` + `/api/v1/metrics` | **Strong** — Scrypt, JWT, Ed25519 WS auth, rate limiting, CSWSH Origin guard, replay nonces, `0` prod vulns | Yes (`Dockerfile`, `.env.example`) | Needs managed VPS + TLS reverse proxy (`wss://`/`https://`) + automated cron snapshot off-box |
| **`infra/coturn/`** (`turn`) | **Template Ready** — Hardened `turnserver.conf` with TLS `5349`, HMAC ephemeral creds, private-IP SSRF blocks | **Strong** — Matches `IceConfigProvider` HMAC-SHA1 | Config ready (`infra/coturn/turnserver.conf`) | Needs real VPS IP, Let's Encrypt cert, and cellular carrier field validation |
| **`host-windows/`** (`.exe`) | **Core Verified, Installer Unsigned** — `25/25` unit/loopback/encoder tests + live Browser E2E pass | **Good** — DPAPI keystore, UAC least-privilege, `ReleaseAllInputs` verified | Installer built (`56.39 MB`), clean uninstall verified | **Unsigned (`Authenticode: NotSigned`)** — SmartScreen warning blocks trusted public launch |
| **`mobile-client/`** (`.apk`) | **Emulator & Unit Verified** — `0` analyzer issues, `13/13` tests, signed upload APK built | **Good** — Externalized keystore, Ed25519 + HPKE | Signed APK (`105.27 MB`, SHA-256 verified) | **Physical phone Wi-Fi & WAN testing blocked (`0` phones attached locally)** |

---

## 2. Subdomain & Deployment Target Architecture

| Subdomain | Service | TLS Requirement | Hosting Platform |
| --- | --- | --- | --- |
| `https://www.<domain>` | `website/` Official Portal | Vercel Edge HTTPS (HSTS preload) | Vercel |
| `https://app.<domain>` | `browser-client/` Web Console | Vercel Edge HTTPS (`connect-src 'self' https: wss:`) | Vercel |
| `https://signal.<domain>` | `signaling-server/` REST (`/api/v1/*`) + WebSocket (`/ws`, `/v1/ws`) | Caddy / Nginx TLS 1.2+ terminating HTTPS/WSS (`443 -> 127.0.0.1:8787`) | Linux VPS (`Docker`) |
| `turn.<domain>` | Coturn STUN/TURN Relay | `turns:turn.<domain>:5349?transport=tcp` + `turn:...:3478?transport=udp` | Same or Dedicated VPS |

---

## 3. Resource, Scaling & Quota Limits Verified

- **REST Rate Limit:** Default `100` req / `60s` (`SARA_REST_RATE_LIMIT_MAX`, `/health` exempted).
- **WebSocket Frame Size & Rate Limit:** `maxPayload: 65536` bytes (`app.ts`), `60` msgs / `10s` per socket; disconnect `4029` above `2x` burst.
- **SQLite Retention Hygiene:** Background sweep every `60s` purges expired `replay_nonces` (`db.runRetentionCleanup()`).
- **Coturn Per-User Quota:** `user-quota=12`, `total-quota=200`, `max-bps=3145728` (~25 Mbps/session ceiling), relay ports `49152–49652`.
- **Single-Node Boundary:** Current SQLite DB + in-memory `connections` map supports single signaling instance (~hundreds to low thousands of concurrent idle devices cleanly). Multi-node horizontal scaling is post-beta work (PostgreSQL + Redis pub/sub).

---

## 4. Must-Fix Launch Blockers Before Public General Availability

1. **Acquire & Apply Windows Authenticode Signing Certificate** (`AnyRemote-Host-Setup-0.2.0-beta.1.exe` currently `NotSigned`).
2. **Execute Physical Android Device Verification** on real phone hardware over LAN Wi-Fi and cellular/TURN relay.
3. **Provision Cloud VPS, Domain DNS, TLS Reverse Proxy & Coturn** using `infra/` and validate real carrier NAT traversal.
4. **Configure Off-Host Encrypted SQLite Snapshot Backup Job** calling hot backup (`node:sqlite backup()` / `DatabaseStore.backupTo`) + verified restore test on target host.
