# Sara (AnyRemote) — Browser Authentication & Session Management

## 1. Account Authentication & Zero-`localStorage` Token Handling

- **Backend Integration:** Consumes `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, and `GET /api/v1/auth/me` on `signaling-server/`.
- **In-Memory Tokens Only:** `accessToken` and `refreshToken` live strictly inside React heap state (`AuthContext.tsx`) — **never persisted in `localStorage` or `sessionStorage`**.
- **Session Expiration Handling:** `AuthContext` schedules an automatic refresh before/at JWT `exp`; failed refresh clears memory credentials cleanly and routes unauthenticated access back to `/login`.
- **Automatic Browser Device Registration:** Upon sign-in or account creation, the browser client registers its `WEB-XXXX-XXXX` public keys (`ed25519Pub`, `x25519Pub`) via `POST /api/v1/devices` (never uploading private keys).

## 2. Browser Cryptographic Identity (`WEB-XXXX-XXXX`)

- Implemented in `browser-client/src/crypto/identity.ts`:
  - Derives deterministic Crockford Base32 IDs (`WEB-CC6W-TAB6` test vector verified identically against Windows C# and Android Dart).
  - Stores keypairs in **IndexedDB (`sara-browser-keystore`)**, with one-click keypair rotation (`resetBrowserIdentity`) available on `/settings`.
- **WebSocket Challenge Authentication:**
  - `BrowserRemoteSessionManager` sends `register` over `/ws`, signs `auth|<webDeviceId>|<nonce>|<ts>` with its `Ed25519` private key, and completes `auth_ok` before any WebRTC signaling envelope is accepted.
