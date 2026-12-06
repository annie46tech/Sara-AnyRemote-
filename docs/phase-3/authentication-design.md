# Sara (AnyRemote) — Authentication & Authorization Design

**Project:** Sara (AnyRemote) Phase 3  
**Guiding Principle:** The signaling server coordinates identity proofs and access control lists; it **never** holds user/device private signing keys and **never** obtains implicit remote desktop control.

---

## 1. Dual Identity Planes

### A. User Account Plane (REST Control API)
- **Account Identifiers:** UUID `id`, normalized `email`, `display_name`, role (`user`, `tester`, `developer`, `admin`).
- **Password Hashing:** `crypto.scrypt` with random 16-byte per-user salt (`N=16384, r=8, p=1`, 64-byte derived key stored in `scrypt$...` PHC-style encoded string; compared using `crypto.timingSafeEqual`). Zero plaintext passwords stored or logged.
- **Access Tokens:** HMAC-SHA256 signed JWT (`typ: "JWT"`, `alg: "HS256"`) with short lifetime (`15m`), `sub` (user ID), `role`, `jti`, and `iat`/`exp`. Refresh/session tokens are stored only as SHA-256 hashes in `user_sessions` for rotation & revocation.

### B. Cryptographic Device Plane (WebSocket Signaling)
- **Device Keypairs:** Every Windows Host and Mobile Client owns a local `Ed25519` keypair (signing/authentication) and `X25519` keypair (HPKE key sealing). Private keys stay strictly inside Windows DPAPI (`DpapiTrustStore.cs`) and Android Keystore / `FlutterSecureStorage` (`trust_store.dart`).
- **Deterministic Device ID Verification:** On device registration (`POST /api/v1/devices` or WS `register`), the server deterministically verifies:
  ```text
  DeriveDeviceId(ed25519PubBytes, prefix) === deviceId
  ```
  using the exact SHA-256 + 40-bit Crockford Base32 algorithm in `DeviceIdentity.cs` (`XXXX-XXXX`), preventing public key / ID substitution.
- **Challenge-Response Sign-In (`Ed25519`):**
  - Server verifies signatures using Node built-in `crypto.verify(null, messageBytes, spkiPublicKey, signatureBytes)` wrapping raw 32-byte Ed25519 keys cleanly in standard RFC 8410 ASN.1 SPKI DER headers (`302a300506032b6570032100 + raw32Bytes`).
  - Signed payload: `"auth|<deviceId>|<nonce>|<timestampUnix>"`.

---

## 2. Replay Protection

1. **Nonce Tracking:** Challenges issue 32 cryptographically random bytes (`crypto.randomBytes(32)`). Each `(deviceId, nonce)` pair is single-use and persisted in `replay_nonces` (with TTL expiration cleanup) so replaying an intercepted `auth_response` fails immediately.
2. **Timestamp Window:** Envelopes requiring replay guarantees enforce `|serverNowSec - envelope.timestamp| <= 60`.

---

## 3. Authorization Boundaries

- **Pairing Approval Required:** Clients cannot send `session_offer` to a Windows Host without an active, non-revoked `device_trust_links` row created either by an approved `pair_approved` exchange or explicit user-owned device linking.
- **Session Ownership Validation:** `session_answer`, `ice_candidate`, `ice_restart`, and `session_terminate` check that BOTH `conn.deviceId` and `to` match the stored `(host_device_id, client_device_id)` pair for `sessionId` and neither device is revoked.
- **Account-Scoped Device Management:** REST routes (`GET /api/v1/devices`, `POST /api/v1/devices/:id/revoke`, `GET /api/v1/sessions`) enforce `device.owner_user_id === req.user.id` unless explicitly permitted by admin role.
- **Database + API Defense-in-Depth:** Parameterized SQL queries throughout, foreign key constraints enforced (`PRAGMA foreign_keys = ON`), explicit ownership filters in repository methods.
- **DataChannel Enforcement Preserved:** Even after signaling routes an authenticated peer, Windows `RemoteDesktopSession` still verifies remote DTLS certificate fingerprint AND demands WebRTC DataChannel `session_auth` before screen capture or `SendInput` unlocks.
