# Sara (AnyRemote) — Phase 5 Automated & Browser Testing Results

**Date:** 2026-12-07

---

## 1. Unit, Crypto & UI Tests (`vitest run`)

Command: `cd browser-client && npm run typecheck && npm test && npm run build`

- **TypeScript (`tsc --noEmit` & `tsc -b`):** Passed (`0` errors).
- **Vitest Suite (`test/protocol_crypto_ui.test.tsx`):** **6/6 passed**:
  1. Crockford `deriveDeviceId` (`PC-CC6W-TAB6`, `WEB-CC6W-TAB6`) & official RFC 9180 Appendix A.2 HPKE shared secret + ChaCha20-Poly1305 seal/open & AAD tamper detection.
  2. All 6 canonical `shared/protocol/test-vectors/wire-vectors.json` binary frames + `Telemetry` decode.
  3. Signed `anyremote://pair?v=1&...` QR URI verification, SAS generation, and tamper rejection.
  4. Letterboxed `mapClientPointToNormalized`, `resolveWindowsKey`, `normalizeWheelDelta`, and `buildRtcIceServers` TURN merge.
  5. HTTPS/WSS validation & zero `localStorage` verification + unauthorized redirect from `/dashboard` -> `/login`.
  6. Blocking insecure `http://` endpoint selection inside Login UI.

---

## 2. Live Browser E2E Tests (`node e2e/browser_e2e.mjs`)

**Environment:** Real Fastify `signaling-server` (`127.0.0.1` + SQLite + `turn_ephemeral`) + Real Vite production preview (`browser-client/dist`) + **Headless Chromium** (`C:\Program Files\Google\Chrome\Application\chrome.exe`) + **Simulated Peer Host inside second Playwright WebRTC context** (`<canvas>.captureStream()` video + HPKE/Ed25519 + real binary DataChannels).

- **Verified Assertions (`task-1675`, Exit `0`, `consoleErrors: []`, `pageErrors: []`):**
  - `unauthorizedRedirected`: `true` (`/dashboard` without auth -> `/login`)
  - `registeredAndLocalStorageEmpty`: `true` (`window.localStorage.length === 0`)
  - `qrPairedWithSas`: `true` (`anyremote://pair?...` verified + SAS confirmed -> SQLite trust link created)
  - `turnSecretNeverLeaked`: `true`
  - `webrtcVideoRendered`: `true` (`<video>` element decoded live RTCPeerConnection frames)
  - `binaryInputsReceivedCount`: `6` (`MouseAbs`, `MouseButton`, `MouseWheel`, `KeyEvent`)
  - `blurReleasedKeys`: `true` (`window.blur` dispatched `KeyEvent(isDown=false)` for held `KeyA`)
  - `cleanSessionTerminate`: `true` (`Disconnect` transmitted `session_terminate`)
  - `deviceRevokedBlocked`: `true` (revoking host disabled dashboard connection cleanly)

---

## 3. Cross-Browser & Physical Host Matrix

| Browser / Path | Status | Details |
| --- | --- | --- |
| **Chromium (Headless Chrome 144+)** | **Verified (vs Live `signaling-server` + Simulated WebRTC Host)** | Full auth, pairing, WebRTC video, DataChannels, binary inputs, blur safety, revocation, 0 errors. |
| **Firefox (Playwright Engine)** | **Not Executed Locally** | Playwright Firefox binary not downloaded locally (`ms-playwright/` lacks `firefox`). Code avoids Chrome-only APIs and falls back cleanly on `@noble/ciphers` ChaCha20. |
| **WebKit / Safari (Playwright Engine)** | **Not Executed Locally** | Playwright WebKit binary not downloaded locally (`ms-playwright/` lacks `webkit`). |
| **Browser Client <-> Real Physical `AnyRemote.TrayApp.exe`** | **Partially Verified (Protocol Vectors Only)** | Canonical WireCodec hex vectors, Crockford IDs, RFC 9180 HPKE, and `SignalingClient.cs` auth match identically, but live WGC `AnyRemote.TrayApp.exe` <-> Chromium `RTCPeerConnection` streaming was not run against an interactive Windows desktop tray UI in this headless test pass. |
| **Mobile Touch Browsers (Chrome Android / iOS Safari)** | **Not Tested (UI Ready for Viewing Only)** | Responsive layout & floating touch-friendly shortcut HUD implemented; full mobile-browser control unverified. |
