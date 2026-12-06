# Sara (AnyRemote) — Phase 6 Comprehensive Security Audit Report

**Audit Scope:** `host-windows/`, `mobile-client/`, `browser-client/`, `signaling-server/`, `website/`, `infra/`  
**Branch:** `feature/phase-6-public-release`  
**Date:** 2026-12-07

---

## 1. Executive Risk Summary

No unmitigated **Critical** or **High** vulnerabilities remain in code prior to beta deployment; **4 defense-in-depth improvements** (including WebSocket CSWSH Origin protection and real C#↔Browser crypto alignment) were implemented and regression-tested during Phase 6. Two **Operational Blockers** remain outside code (Windows commercial Authenticode certificate + live TLS/VPS TURN provisioning).

---

## 2. Cryptographic & Protocol Verification Across All Components

| Control | Implementation Verified | Status |
| --- | --- | --- |
| **Device Identity (`PC-` / `MOB-` / `WEB-`)** | Ed25519 + X25519 keypairs; deterministic Crockford Base32 first 40 bits of SHA-256 (`DeviceIdentity.cs`, `signaling-server/src/crypto/identity.ts`, `browser-client/src/crypto/identity.ts`). Checked server-side on REST & WS registration (`DEVICE_ID_MISMATCH`). | **Verified** |
| **Private Key Custody** | Windows: `DpapiTrustStore` (DPAPI user scope); Browser: `IndexedDB` (`crypto/identity.ts`), JWTs strictly in React memory (`localStorage` & `sessionStorage` empty); Server SQLite stores zero private keys. | **Verified** |
| **Signaling E2E Encryption** | RFC 9180 HPKE Base (`DHKEM(X25519)`, `HKDF-SHA256`, `ChaCha20-Poly1305`) with `info = "anyremote-signaling-v1"` and `aad = sessionId`; outer Ed25519 signatures over `offer\|...`, `answer\|...`, `ice\|...`. Cross-verified C# ↔ Browser live. | **Verified** |
| **Media & Input Encryption** | WebRTC DTLS-SRTP with explicit SDP fingerprint pinned inside HPKE envelope and checked via `ondtlsstatechange` (`RemoteDesktopSession.cs`) + SDP answer check (`remoteSessionManager.ts`). | **Verified** |
| **DataChannel Session Proof** | Random nonce `session_challenge` signed by peer Ed25519 private key (`session_auth`) before screen frames or input injection activate. | **Verified** |
| **Replay Protection** | Persistent SQLite `replay_nonces` (`120s` TTL + `±60s` timestamp skew) + Windows host in-memory `ReplayProtector`. | **Verified** |
| **TURN Ephemeral Credentials** | `IceConfigProvider` mints time-limited HMAC-SHA1 credentials (`SARA_TURN_TTL_SECONDS=300`); `SARA_TURN_SHARED_SECRET` never appears in REST, WS, or Browser DOM. `infra/coturn/turnserver.conf` blocks loopback, multicast, RFC 1918, and link-local `169.254.0.0/16` SSRF targets. | **Verified** |
| **Stuck-Input Safety Failsafe** | `Win32InputInjector.ReleaseAllInputs()` fires unconditionally on disconnect, blur (`window.blur`), `session_terminate`, and ICE restart (`ActiveKeys=0 ActiveButtons=None` verified). | **Verified** |

---

## 3. Security Findings & Remediation Log

### Finding S-01 (Medium — Remediated in Phase 6): Missing WebSocket Upgrade `Origin` Validation (CSWSH)
- **Observation:** `signaling-server/src/app.ts` configured `@fastify/cors` for HTTP REST endpoints, whereas `SignalingHub.registerRoutes()` accepted WebSocket upgrades on `/ws` and `/v1/ws` regardless of the HTTP `Origin` header.
- **Risk:** Although device auth requires an Ed25519 challenge signature, accepting arbitrary third-party web origins increases DoS/flooding surface from malicious web pages.
- **Remediation:** Added `isOriginAllowed()` + Fastify `preValidation` hook (`HTTP 403 ORIGIN_FORBIDDEN`) and handler close fallback (`4003`) in `signaling-server/src/ws/signalingHub.ts`, matching normalized `config.corsOrigins` when an `Origin` header is sent while still allowing native C# Windows / Dart mobile sockets that omit `Origin`. Added automated Vitest coverage (`12/12` pass).

### Finding S-02 (Medium — Remediated in Phase 6): Unsigned/Untrusted Pairing Sync Gap Between Browser & Windows DPAPI Store
- **Observation:** Browser pairing persisted trust in signaling SQLite via REST without forwarding `pair_request` to the host over WebSocket, and `PairingManager.cs` only expected `"MOB"` prefixes.
- **Remediation:** Enforced matching `"WEB"` Ed25519 prefix verification + signed `pair-req|...` WebSocket handshake (`sendWsPairRequest`) so Windows Host local `DpapiTrustStore` explicitly authorizes every paired browser keypair.

### Finding S-03 (Low/Operational — Held Open): Unsigned Windows Binary (`Authenticode: NotSigned`)
- **Observation:** `AnyRemote-Host-Setup-0.2.0-beta.1.exe` is unsigned locally (`Status: NotSigned`) because no commercial code-signing certificate is provisioned.
- **Mitigation:** Installer remains withheld from public download on `website/` (`Coming Soon` status enforced). Must obtain OV/EV Authenticode cert before public distribution.

### Finding S-04 (Low/Info — Documented): Production Dependency Vulnerability Scan
- **`npm audit --omit=dev` (`website/`, `browser-client/`, `signaling-server/`):** **0 vulnerabilities** (`found 0 vulnerabilities` across all 3 packages).
- **Dev-only advisories:** Previously documented dev-only `esbuild`/`vitest` advisories do not ship in compiled static assets or `npm prune --omit=dev` Docker runtime images.

### Finding S-05 (Low/Info — Documented): Secret Hygiene Check
- Inspected `.gitignore`, `infra/.env.example`, `signaling-server/.env.example`, `browser-client/.env.example`, `website/.env.example`. Zero production secrets, keystores, `.pfx`/`.jks` files, or `.sqlite` databases are tracked in Git.
- Production `NODE_ENV=production` refuses startup if `SARA_JWT_SECRET` is absent or `< 32` characters (`env.ts` line 63–67) or if `SARA_ICE_MODE=turn_ephemeral` lacks `SARA_TURN_SHARED_SECRET`.
- Android `HostSettings.ResolveEffectiveSignalingUrl()` and Browser `validateEndpointConfig()` strictly reject non-`https://` / non-`wss://` URLs outside `localDev`.
