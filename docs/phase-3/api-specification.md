# Sara (AnyRemote) — REST & WebSocket API Specification (`v1`)

**Base Path:** `/api/v1`  
**WebSocket Paths:** `/ws` and `/v1/ws`  
**Content-Type:** `application/json`

---

## 1. Health & Version Endpoints

### `GET /api/v1/health` (also aliased at `GET /health`)
- **Auth:** Public
- **Response (`200 OK`):**
  ```json
  {
    "status": "ok",
    "service": "sara-signaling",
    "project": "AnyRemote",
    "version": "0.2.0-beta.1",
    "apiVersion": "v1",
    "uptimeSeconds": 12,
    "onlineDevices": 2,
    "activeSessions": 1
  }
  ```

---

## 2. Authentication Endpoints

### `POST /api/v1/auth/register`
- **Auth:** Public (Rate-limited)
- **Body:** `{ "email": "user@example.com", "password": "min-10-chars-strong-secret", "displayName": "Alex" }`
- **Response (`201 Created`):** `{ "user": { "id", "email", "displayName", "role" }, "accessToken", "refreshToken", "expiresInSeconds": 900 }`

### `POST /api/v1/auth/login`
- **Auth:** Public (Rate-limited)
- **Body:** `{ "email": "user@example.com", "password": "..." }`
- **Response (`200 OK`):** Same token envelope; `401` on invalid credentials.

### `POST /api/v1/auth/refresh`
- **Body:** `{ "refreshToken": "..." }`
- **Behavior:** Rotates refresh token hash in `user_sessions` and returns a new `accessToken` + `refreshToken`.

---

## 3. Device Registration, Presence & Revocation

### `POST /api/v1/devices`
- **Auth:** Bearer User JWT (`Authorization: Bearer <accessToken>`)
- **Body:** `{ "deviceId": "PC-XXXX-XXXX", "deviceName": "Workstation", "platform": "windows", "ed25519Pub": "<b64u>", "x25519Pub": "<b64u>", "appVersion": "0.2.0-beta.1" }`
- **Security Checks:** Verifies Crockford Base32 `DeriveDeviceId(ed25519Pub, prefix) === deviceId`, prevents stealing an ID owned by another user (`409` / `403`), never accepts private keys.

### `GET /api/v1/devices`
- **Auth:** Bearer User JWT
- **Response (`200 OK`):** Owned devices enriched with live in-memory WebSocket `online` status, `lastSeenAt`, and `revokedAt`.

### `POST /api/v1/devices/:deviceId/revoke`
- **Auth:** Bearer User JWT (owner only)
- **Body:** `{ "reason": "Device lost or replaced" }`
- **Behavior:** Sets `devices.revoked_at`, revokes all active `device_trust_links` involving `:deviceId`, terminates open sessions, logs a `device_revoked` audit record, and disconnects active WebSocket connections for `:deviceId`.

---

## 4. Pairing & Session Coordination Endpoints

### `POST /api/v1/pairings` & `POST /api/v1/pairings/:pairingId/respond`
- **Auth:** Bearer User JWT (validating ownership / peer participation)
- **Purpose:** Creates explicit pairing state (`hostDeviceId`, `clientDeviceId`, optional `allowClipboard`) or approves/rejects pending pairings cleanly with persistent audit records.

### `GET /api/v1/sessions`
- **Auth:** Bearer User JWT (returns only sessions involving devices owned by `req.user.id`).

### `POST /api/v1/sessions/:sessionId/terminate`
- **Auth:** Bearer User JWT (verifies user owns host or client of `:sessionId`). Marks session `terminated` and dispatches `session_terminate` envelope to live peer WebSockets so Windows triggers `ReleaseAllInputs()`.

### `GET /api/v1/ice-config` (Phase 3.5 STUN/TURN Preparation Boundary)
- **Auth:** Bearer User JWT
- **Behavior:** Returns current Phase 3 configuration (`mode: "lan-only"`, `iceServers: []`, `turnEnabled: false`) unless future Phase 4 STUN/TURN credentials are explicitly configured with TTL-limited HMAC-SHA1 ephemeral secrets. Never issues unauthenticated public TURN credentials.

---

## 5. Standard Error Shape

```json
{
  "error": {
    "code": "UNAUTHORIZED_SESSION",
    "message": "No active trusted pairing exists between source and target device."
  }
}
```
