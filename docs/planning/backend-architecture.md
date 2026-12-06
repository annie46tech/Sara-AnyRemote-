# AnyRemote — Backend & Signaling Server Architecture

**Target Location:** `signaling-server/` (Node.js 22 + TypeScript + Fastify 5)  
**Notice:** Audit verified zero existing `signaling-server/` files on disk; this architecture specifies a clean greenfield service compatible with existing `SignalingClient.cs` (`host-windows/`) and `LanSignalingClient` patterns (`mobile-client/`).

---

## 1. Service Decomposition & Runtime Topology

The backend runs as a modular Fastify application structured into cleanly separated domain plugins so control-plane web APIs, real-time WebSocket signaling, and beta analytics scale or deploy independently if needed:

```text
signaling-server/src/
├── server.ts                  # Fastify boot, helmet/CORS, graceful shutdown
├── config/env.ts              # Zod-validated env config (PG URL, Redis URL, JWT, TURN secret)
├── plugins/
│   ├── postgres.ts            # pg / Drizzle or Kysely parameterized pool
│   ├── redis.ts               # ioredis presence, pub/sub, rate-limit store
│   └── auth-guard.ts          # JWT + CSRF/origin + revocation verification
├── modules/
│   ├── auth/                  # Register, Login, Refresh rotation, Password reset, TOTP MFA
│   ├── devices/               # Device registration, PC/MOB/WEB trust links, rename, revoke
│   ├── signaling/             # WSS /ws endpoint (existing SignalingEnvelope router + TURN minter)
│   ├── releases/              # Verified installer & APK manifest CRUD + SHA-256 verification
│   ├── beta/                  # Consent status, opt-in telemetry ingest, crash reports, feedback
│   └── analytics/             # Authenticated Developer Beta Dashboard summary queries
└── jobs/
    └── cleanup.ts             # Prune expired pairing codes, stale presence, withdrawn telemetry
```

---

## 2. REST API Surface (`/api/v1`)

| Module | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| **Auth** | `POST /auth/register` | Public (rate-limited) | Create user account (Argon2id hash), issue verification email & initial session |
| **Auth** | `POST /auth/login` | Public (rate-limited) | Verify password (+ TOTP if enabled), set `HttpOnly` Refresh cookie + return 15m Access JWT |
| **Auth** | `POST /auth/refresh` / `logout` | Refresh Cookie | Rotate refresh token family; detect reuse; revoke session |
| **Devices** | `GET /devices` | User JWT | List owned host PCs (`online` from Redis presence TTL), paired mobile/browser clients |
| **Devices** | `POST /devices/enroll-host` | User JWT | Issue short-lived host enrollment code for Windows `TrayApp` to link PC to user account |
| **Devices** | `POST /devices/pair/initiate` | User JWT / Device | Proxy/coordinate account-verified pairing between user's Mobile/Browser device and PC |
| **Devices** | `DELETE /devices/:deviceId` / `POST /devices/:deviceId/revoke` | User JWT | Permanently revoke device trust link, publish Redis `revoke_peer` to active WSS sockets |
| **Sessions** | `POST /sessions/turn-credentials` | User JWT + Device Auth | Mint time-limited (`300s`) `coturn` HMAC-SHA1 ephemeral `IceServerDescriptor[]` only for active trusted pair |
| **Releases** | `GET /releases/latest` | Public | Return verified, published Windows `.exe`/`.msi` and Android `.apk` URLs, version, SHA-256, changelog, min specs |
| **Beta** | `GET/PUT /beta/consent` | User JWT | Read, grant, or withdraw explicit diagnostic telemetry consent (`consented_at`/`withdrawn_at`) |
| **Beta** | `POST /beta/telemetry` | Device/User Auth | Accept structured metrics ONLY if user/device consent is active (`403` otherwise); strict Zod allowlist |
| **Beta** | `POST /beta/crash` & `POST /beta/feedback` | Optional User JWT | Submit scrubbed crash trace, bug report, or feedback |
| **Developer** | `GET /dev/analytics/overview` | Role = `developer`/`admin` | Aggregated beta metrics (installs, success rate, P50/P95 RTT, FPS, bitrate, loss, crashes) |

---

## 3. WebSocket Signaling Compatibility (`wss://signal.../ws`)

Preserves 100% compatibility with existing C# `SignalingClient.cs` (`host-windows`) and `SignalingEnvelope` JSON contract:

1. **Host / Client Connect & Register:**
   - Socket opens `wss://signal.anyremote.app/ws`.
   - Device sends `{ "type": "register", "from": "PC-XXXX-XXXX", "payload": "{deviceId,deviceName,platform,ed25519Pub,x25519Pub}" }`.
2. **Ed25519 Challenge-Response Authentication:**
   - Server generates 32-byte random `nonce`, stores in Redis (`sig:nonce:<connId>`, TTL `30s`), sends `{ "type": "auth_challenge", "nonce": "..." }`.
   - Device responds `{ "type": "auth_response", "from": ..., "nonce": ..., "signature": Base64Url(Ed25519.Sign("auth|<deviceId>|<nonce>|<ts>")), "timestamp": ts }`.
   - Server verifies `|now - ts| <= 60s`, verifies Ed25519 signature against stored `ed25519Pub` (or user-scoped enrollment for first-time registration), marks connection authenticated in Redis (`presence:<deviceId>` TTL `45s`, refreshed by WebSocket ping/pong), and replies `{ "type": "auth_ok" }`.
3. **Authorization & Blind Envelope Relay:**
   - Server validates incoming envelope `type` (`pair_request`, `pair_approved`, `pair_rejected`, `session_offer`, `session_answer`, `session_rejected`, `ice_candidate`, `ice_restart`, `revoke_peer`):
     - Sender `from` must equal authenticated socket `deviceId`.
     - For `session_offer`/`ice_restart`: Server checks PostgreSQL `device_trust_links` (active, non-revoked) **AND** injects fresh 300s ephemeral `iceServers` (`stun:` + `turns:`/`turn:`) onto `session_offer` (`SignalingEnvelope.IceServers`, already natively consumed by `RemoteDesktopSession.cs:227`!).
     - Routes JSON text to target peer's active WebSocket (cross-node via Redis Pub/Sub `ws:route:<targetDeviceId>`).
   - Server **never** decrypts `sealedPayload` (RFC 9180 HPKE ciphertext).

---

## 4. Compatibility Plan for Windows Host & Android Client

- **Zero Breaking Changes Required Today:** Local Wi-Fi discovery (`MdnsAdvertiser` + `LanSignalingServer` port `47832`) continues working completely offline without any backend dependency.
- **Minimal Opt-In Cloud Link (Later Implementation Phase):**
  1. In `host-windows`: Allow configuring real production `wss://signal.<domain>/ws` (replacing placeholder `.local` URL in `HostSettings`), add an optional **"Link to AnyRemote Account"** QR/6-digit enrollment step in `AnyRemote.TrayApp`, and forward WebRTC telemetry summaries via HTTPS only when explicit opt-in consent is active.
  2. In `mobile-client`: Enforce TLS `wss://` for remote signaling, add optional Sign-In screen for account-synced PC list & TURN remote launch, while keeping offline LAN pairing/direct connect intact.
