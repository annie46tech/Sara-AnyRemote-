# Sara (AnyRemote) — STUN/TURN (`coturn`) Configuration & Security Guide

**Configuration Artifacts:**
- `infra/coturn/turnserver.conf`
- `infra/docker-compose.yml`
- `signaling-server/src/config/ice.ts` (`IceConfigProvider`)
- `signaling-server/src/routes/sessions.ts` (`GET /api/v1/ice-config`, `POST /api/v1/sessions/ice-refresh`)

---

## 1. Ephemeral Time-Limited Credential Flow (`use-auth-secret`)

1. Coturn and `signaling-server` share a server-only 256-bit HMAC secret (`SARA_TURN_SHARED_SECRET`) injected solely via runtime environment variables.
2. When `SARA_ICE_MODE=turn_ephemeral`, `IceConfigProvider.getSessionIceConfig(sessionId)` computes:
   - `username = "<unixExpiry>:<sanitizedSessionOrUserId>"` (`TTL = 300s` default)
   - `credential = Base64(HMAC-SHA1(SARA_TURN_SHARED_SECRET, username))`
3. Server delivers `IceServerDescriptor[]` only to:
   - Authenticated REST device owners (`GET /api/v1/ice-config`, `POST /api/v1/sessions/ice-refresh`), and
   - Paired peer hosts on authorized WebSocket `session_offer` delivery.
4. Shared secrets are **never** embedded in `website/`, `.env.example`, client binaries, or REST/JSON responses.

---

## 2. Hardening Controls in `infra/coturn/turnserver.conf`

- **Authentication Enforcement:** `lt-cred-mech` + `use-auth-secret` (unauthenticated relays disabled).
- **TLS over TCP (`turns:5349`):** Enforces TLS 1.2+ (`no-tlsv1`, `no-tlsv1_1`) with AEAD cipher suite list.
- **SSRF & Internal Network Protection:** Blocks `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16` (cloud metadata IP), `127.0.0.0/8`, and CGNAT `100.64.0.0/10`, plus `no-loopback-peers` & `no-multicast-peers`.
- **Bandwidth & Allocation Caps:** `user-quota=12`, `total-quota=200`, `max-bps=3145728` (~25 Mbps cap per session), restricted UDP relay port range `49152–49652`.
- **Credential Rotation Procedure:** Set both current and previous `static-auth-secret` lines briefly inside `turnserver.conf` during rotation (`<= TTL` 5 min overlap), rotate `SARA_TURN_SHARED_SECRET` on `signaling-server`, then remove the old secret from `turnserver.conf` and reload Coturn (`SIGHUP`).
