# Sara (AnyRemote) — Multi-Browser Compatibility Report (`0.2.0-rc.1`)

**Test Script:** [browser_compat_matrix.mjs](file:///g:/Anydesk/browser-client/e2e/browser_compat_matrix.mjs)  
**Test Architecture:** Each browser target executed live against a fresh **real `.NET 10` Windows Host (`AnyRemote.LiveVerify.exe --serve-cloud`)** and **real Node `signaling-server/`**.  
**Audit Date:** 2026-12-07

---

## 1. Compatibility Matrix Results

| Verification Check | Google Chrome (`158.0.0.0`) | Microsoft Edge (`158.0.0.0`) | Mozilla Firefox (`159.0`, Playwright) | Playwright WebKit (`27.2`, WinCairo) |
| --- | --- | --- | --- | --- |
| **Login / Account Register (`localStorage === 0`)** | **PASS** | **PASS** | **PASS** | **PASS** |
| **Device Dashboard Rendering** | **PASS** | **PASS** | **PASS** | **PASS** |
| **QR URI Ed25519 + 6-Digit SAS Pairing (`[HOST_PAIR_APPROVE]`)** | **PASS** | **PASS** | **PASS** | **PASS** |
| **WebRTC DTLS-SRTP + DataChannel (`session_auth`)** | **PASS** | **PASS** | **PASS** | **FAIL (`RTCPeerConnection` undefined)** |
| **Live H.264 Desktop Video Rendered (`1728x1080`)** | **PASS (`1728x1080`)** | **PASS (`1728x1080`)** | **PASS (`1728x1080`)** | **FAIL** |
| **Mouse Move / Click & Keyboard Binary Input** | **PASS** | **PASS** | **PASS** | **N/A** |
| **Session Termination (`[HOST_SESSION] Ended`)** | **PASS** | **PASS** | **PASS** | **N/A** |
| **Cycle 2 Reconnection (`1728x1080` stream)** | **PASS** | **PASS** | **PASS** | **N/A** |
| **Browser Refresh Auth Reset (`-> /login`)** | **PASS** | **PASS** | **PASS** | **N/A** |
| **Browser Console / Uncaught Page Errors** | **`0` / `0`** | **`0` / `0`** | **`0` / `0`** | **`0` / `0`** |

---

## 2. Engine-Specific Notes & Recorded Failures

1. **Chromium Family (Chrome & Microsoft Edge — Supported):**
   - Full WebRTC H.264 Constrained Baseline decode, SCTP DataChannels (`control`, un-ordered/0-retransmit `mouse-move`), and `getStats()` FPS/bitrate/RTT reporting verified end-to-end against SIPSorcery Windows Host.
2. **Mozilla Firefox (`Firefox/159.0` — Supported):**
   - Initially untested in Phase 6; freshly verified end-to-end in Phase 7 against the real Windows Host! Negotiated DTLS-SRTP + H.264 cleanly (`1728x1080`, `Auth=True`), dispatched binary inputs cleanly, disconnected, and reconnected cleanly (`phase7_compat_firefox.png`).
3. **Playwright WebKit `27.2` on Windows vs Apple Safari (`macOS` / `iOS`):**
   - **Observed Failure:** Connecting to remote stream halted cleanly with UI error card `"Can't find variable: RTCPeerConnection"` (`phase7_compat_webkit.png`). Playwright's Windows WebKit (`win-cairo`) port is compiled without `ENABLE_WEB_RTC`.
   - **Action Taken:** Added explicit capability check (`typeof RTCPeerConnection === 'undefined'`) in `remoteSessionManager.ts` displaying a human-readable unsupported-WebRTC browser notice rather than a raw JS exception.
   - **Remaining Gap:** Genuine **Apple Safari on macOS / iPadOS / iOS** (which *does* implement WebRTC H.264) was **not tested** on Apple hardware and must remain listed as *"Unverified on Apple Safari hardware"* until tested on a physical Mac/iPad.
