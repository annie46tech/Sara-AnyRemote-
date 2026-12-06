# Sara (AnyRemote) — Browser Console Beta Test Report (`0.2.0-rc.1`)

**Test Scripts:** [browser_compat_matrix.mjs](file:///g:/Anydesk/browser-client/e2e/browser_compat_matrix.mjs), [real_windows_browser_e2e.mjs](file:///g:/Anydesk/browser-client/e2e/real_windows_browser_e2e.mjs), [browser_e2e.mjs](file:///g:/Anydesk/browser-client/e2e/browser_e2e.mjs)  
**Test Mode:** Invite-only default (`SARA_REGISTRATION_MODE=invite_only`) against live `AnyRemote.LiveVerify.exe` + `signaling-server/`.

---

## 1. Cross-Browser Compatibility Results

| Browser Target | Invite Registration & Login | Dashboard & Refresh Reset | QR + 6-Digit SAS Pairing | WebRTC H.264 Live Video | Binary Mouse/Keyboard & `ReleaseAllInputs` | Disconnect & Reconnect Cycle 2 | Console / Page Errors |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Google Chrome (`158.0.0.0`)** | **PASS** | **PASS** | **PASS** | **PASS (`1728x1080`)** | **PASS** | **PASS** | `0 / 0` |
| **Microsoft Edge (`158.0.0.0`)** | **PASS** | **PASS** | **PASS** | **PASS (`1728x1080`)** | **PASS** | **PASS** | `0 / 0` |
| **Mozilla Firefox (`159.0`)** | **PASS** | **PASS** | **PASS** | **PASS (`1728x1080`)** | **PASS** | **PASS** | `0 / 0` |
| **Playwright WebKit (`27.2` WinCairo)** | **PASS** | **PASS** (refresh untestable after abort) | **PASS** | **FAIL (`RTCPeerConnection` missing in WinCairo)** — caught cleanly with friendly browser message | **N/A** | **N/A** | `0 / 0` |
| **Apple Safari (macOS / iOS hardware)** | **Not tested** | **Not tested** | **Not tested** | **Not tested** | **Not tested** | **Not tested** | — |

---

## 2. Browser Unit & Security Verification (`protocol_crypto_ui.test.tsx` — `8/8` Pass)

- Verifies Crockford `WEB-XXXX-XXXX` identity, RFC 9180 HPKE (`info="anyremote-signaling-v1"`), `WireCodec` canonical vectors & malformed packet throws, QR Ed25519 signature verification, letterboxed coordinates, `https://`/`wss://` URL enforcement, empty `localStorage` invariant, React XSS escaping, and `#reg-invite` Beta Invite Code UI rendering.
