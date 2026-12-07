# Sara (AnyRemote) — Phase 12 Security & Privacy Regression Report

**Phase:** 12 — Local Pilot Execution & Release Candidate Stabilization  
**Test Sources:** `signaling-server` (`17/17`), `host-windows` (`26/26`), `browser-client` (`9/9`), `mobile-client` (`14/14`), `website` (`7/7`), Playwright E2Es (`5` scripts), `npm audit --omit=dev` (`0` vulnerabilities)

---

## 1. Regression Verification Matrix

| Security / Privacy Control | Phase 12 Verification Result | Evidence |
| :--- | :--- | :--- |
| **Invite-Only Registration Default** | **PASS** | Uninvited `POST /api/v1/auth/register` returns `403 INVITE_REQUIRED`; single-use, email binding, expiration, and invite revocation verified (`signaling.test.ts`). |
| **Authentication & JWT Expiry** | **PASS** | Expired JWT access tokens rejected (`401`), single-use refresh rotation (`7d`) blocks replay (`401 INVALID_REFRESH`), memory-only storage (`window.localStorage.length === 0`) verified. |
| **Admin Account & Device Revocation** | **PASS** | `POST /api/v1/admin/users/:userId/revoke` (`admin`-only) & `POST /api/v1/devices/:deviceId/revoke` immediately sever live WS (`4003`), invalidate tokens/trust links, and block future login/registration. |
| **GDPR Data Export & Self-Service Deletion** | **PASS** | `GET /api/v1/auth/export` omits `passwordHash` & refresh tokens; `DELETE /api/v1/auth/account` verifies password (`403` wrong), scrubs `device_name`, revokes keys, and closes WS (`4003`). |
| **Audit Log Redaction & Secret Hygiene** | **PASS** | `/api/v1/audit-logs` verified free of passwords, password hashes, JWTs, refresh tokens, invite secrets, and TURN shared secrets (`signaling.test.ts` + `SecretGrepHits=0`). |
| **Private LAN Scoping vs Public Plaintext Block** | **PASS** | Verified in both [SignalingServerCompatTests.cs](file:///G:/Anydesk/host-windows/src/AnyRemote.Tests/SignalingServerCompatTests.cs) (`ws://public.example.com/ws` throws `InvalidOperationException` even in `LocalDev`; `ws://192.168.1.35:8787/ws` allowed in `LocalDev`) and [protocol_crypto_ui.test.tsx](file:///G:/Anydesk/browser-client/test/protocol_crypto_ui.test.tsx) (`http://public-untrusted.example.com` rejected). |
| **WebSocket Origin (CSWSH) & Rate Limiting** | **PASS** | Disallowed browser `Origin` WS upgrades rejected (`403`/`4003`); HTTP/WS rate limit enforcement verified (`signaling.test.ts`). |
| **Host Consent & `ReleaseAllInputs()` Safety** | **PASS** | QR Ed25519 pairing + host approval preserved; `ReleaseAllInputs()` verified across blur, refresh, disconnect, and extended 31s soak (`ActiveKeys=0 ActiveButtons=None`). |
| **Production Dependency Audits** | **PASS** | `npm audit --omit=dev` = **`0 vulnerabilities`** across `signaling-server`, `browser-client`, `website`; `flutter analyze` = **`0 issues`**. |
