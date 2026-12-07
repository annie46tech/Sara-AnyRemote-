# Sara (AnyRemote) — Phase 13 Final Security Review

**Phase:** 13 — Hardware Validation, Free Distribution & Release Readiness  
**Vulnerability Scans:** `npm audit --omit=dev` (`0` vulnerabilities across all 3 JS apps); `SecretGrepHits=0`; `flutter analyze` (`0` issues); `dotnet` (`0` warnings/errors)

---

## 1. End-to-End Security Control Sign-Off

| Security Control | Architectural Layer | Verification Evidence | Status |
| :--- | :--- | :--- | :--- |
| **Authentication & Token Hygiene** | `signaling-server`, `browser-client` | `scrypt` passwords, 15m JWTs (expired `401`), single-use 7d refresh rotation (`401` on replay), JS heap memory-only browser storage (`localStorage = 0`). | **Verified (`PASS`)** |
| **Invite-Only Beta Access** | `invites.ts`, `auth.ts` | `SARA_REGISTRATION_MODE=invite_only` default; hashed `beta_invites`; single-use, email binding, expiry & revocation verified. | **Verified (`PASS`)** |
| **Device Identity, Ownership & Pairing** | Ed25519 + X25519 + HPKE + SAS | Deterministic Crockford IDs matching across C#, Dart & TS; Ed25519 QR verification + 6-digit SAS + host DPAPI trust store; third-party hijacks blocked. | **Verified (`PASS`)** |
| **Account Deletion, Data Export & Admin Revocation** | `database.ts`, `auth.ts`, `devices.ts` | Self-service `GET /api/v1/auth/export`, password-verified `DELETE /api/v1/auth/account`, owner device revoke, and `admin`-only `POST /api/v1/admin/users/:id/revoke` immediately sever live WS (`4003`). | **Verified (`PASS`)** |
| **Secret Redaction & Audit Integrity** | Fastify `redact` + `/api/v1/audit-logs` | Verified `/api/v1/audit-logs` response leaks zero passwords, hashes, JWTs, refresh tokens, invite secrets, or TURN secrets. | **Verified (`PASS`)** |
| **Rate Limits & WebSocket CSWSH Origin Guard** | `rateLimit`, `signalingHub.ts` | Disallowed browser `Origin` upgrades rejected (`403`/`4003`); HTTP & WS rate limit rejections tested. | **Verified (`PASS`)** |
| **Local LAN vs Production HTTPS/WSS Boundary** | `HostSettings.cs`, `env.ts`, `connectivity_config.dart`, `vercel.json` | Plaintext `ws://`/`http://` strictly restricted to loopback & private LAN (`LocalDev`); public plaintext hosts throw `InvalidOperationException` / validation error; Vercel keeps `'self' https: wss:`. | **Verified (`PASS`)** |
| **Consent, Visibility & `ReleaseAllInputs()` Safety** | `RemoteDesktopSession.cs`, `MainWindow.xaml`, `RemoteSessionPage.tsx` | Host consent required; visible tray/banner indicators active; blur/pagehide/disconnect/revocation/timeout trigger `ReleaseAllInputs()` (`ActiveKeys=0 ActiveButtons=None`). | **Verified (`PASS`)** |
