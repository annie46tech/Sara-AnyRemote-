# Sara (AnyRemote) — Real-Device & Cross-Component Integration Test Report

**Branch:** `feature/phase-6-public-release`  
**Audit Date:** 2026-12-07  
**Classification Strictness:** Every test case below explicitly separates **Verified on real hardware**, **Verified using a real local service**, **Simulated**, and **Not tested**.

---

## 1. Honest Verification Matrix

| Component / Flow | Classification | Actual Execution & Outcome | Evidence / Notes |
| --- | --- | --- | --- |
| **Real Windows Host (`AnyRemote.LiveVerify`) ↔ `signaling-server` ↔ Chromium `browser-client`** | **Verified using real local service + real Windows capture/encoder hardware** | **PASS (`100%`)** — Real C# `.NET 10` `HostSessionCoordinator`, `SignalingClient`, `DpapiTrustStore`, WGC desktop capture, hardware H.264 encoder, SIPSorcery WebRTC, `Win32InputInjector` (`--dry-run` safety flag) connected through real Node `signaling-server` (`SQLite`) to Chromium `1440x900` `browser-client` | Streamed live `1728x1080` desktop H.264 video (`24–28 FPS`, `1 ms` RTT, `2283–8000 kbps`) into `<video>`. Binary mouse/click/wheel/keyboard + `blur` `ReleaseAllInputs` + clean `Disconnect` verified (`ActiveKeys=0 ActiveButtons=None`, `0` console/page errors). Screenshot: `phase6_real_win_browser.png`. |
| **Windows Host Loopback WebRTC & Hardware Capture/Encode Suite (`AnyRemote.Tests`)** | **Verified on real local hardware + loopback WebRTC** | **PASS (`25/25`)** — Ran `dotnet test` outside sandbox for socket binding (`SignalingServerCompatTests`) | Covers `WireCodec` canonical vectors, RFC 9180 HPKE Appendix A.2, `DpapiTrustStore`, `ReplayProtector`, `PairingManager`, SAVPF mobile offerer WebRTC, DXGI monitor enum, and AMD AMF / software H.264 encoding (`1.95 s`). |
| **Signaling Server REST, WS Origin & Backup/Restore Suite (`signaling-server`)** | **Verified using a real local service** | **PASS (`12/12`)** — Fastify + WAL `node:sqlite` + real `ws` clients + hot `backupTo()` snapshot & restore | Verified Crockford ID parity, Ed25519 challenge-response, pairing authorization, revocation (`4003` close), CSWSH disallowed `Origin` rejection (`HTTP 403`), Ephemeral Coturn HMAC-SHA1, and live WAL backup/restore. |
| **Browser Client Crypto, Protocol & Security Unit Suite (`browser-client`)** | **Verified in unit environment (`vitest` / Node / jsdom)** | **PASS (`6/6`)** — `0` TypeScript errors, clean `vite build` | Covers Crockford ID, RFC 9180 HPKE seal/open, `WireCodec` binary encoding parity, TLS/WSS config validation, and memory-only token invariant (`localStorage.length === 0`). |
| **Browser Client Full UI E2E (`browser_e2e.mjs`)** | **Simulated host peer (`<canvas>` WebRTC) + real `signaling-server` + Chromium** | **Verified (see Phase 5 baseline + live re-check)** | Validates UI login/register, TURN secret non-exposure, QR + SAS pairing, stats HUD, blur key release, disconnect, and device revocation UI disablement. |
| **Android Client Static Analysis & Unit Tests (`mobile-client`)** | **Simulated / Unit Tests Only** | **PASS (`13/13` tests, `0` analyzer issues)** | `flutter analyze` and `flutter test` (`protocol_and_crypto_test`, `signaling_interop_test`, `touch_and_widget_test`, `widget_test`) pass cleanly. |
| **Official Website Live Vercel Deployment (`https://sara-anyremote-site.vercel.app`)** | **Verified against live hosted CDN** | **PASS (`9/9` routes HTTP `200`, `7/7` local tests)** | HSTS, CSP, XFO `DENY`, `nosniff`, `Referrer-Policy`, `0` console errors, `0 px` horizontal overflow on desktop (`1440px`) and mobile (`390px`), `Web Console` link present, `Coming Soon` states accurate. |
| **Physical Android Handset Over Wi-Fi / Cellular** | **Not tested in Phase 6** | **BLOCKED (No Hardware)** — `adb devices -l` empty (`0` phones attached) | Only prior Phase 1/2 Android Emulator (`Medium_Phone_API_36.1`) verification exists. Must execute before public APK launch. |
| **Firefox & Safari / WebKit Browser Clients** | **Not tested** | **Unavailable Locally** — Playwright Firefox/WebKit engines absent (`ms-playwright` lacks browsers) | Tested only on real Chromium (`Chrome` `executablePath`). Firefox H.264/DataChannel and iOS/macOS WebKit remain unverified. |
| **Public Cloud VPS + Coturn Multi-Carrier WAN / Symmetric NAT Relay** | **Not tested** | **Pending Infrastructure Approval** | TURN ephemeral HMAC-SHA1 credential minting verified locally; real Coturn UDP/TLS relay over cellular carrier NAT awaits VPS provisioning. |

---

## 2. Critical Cross-Platform Bugs Found & Fixed During Real Integration Testing

Executing the real Windows Host binary (`AnyRemote.LiveVerify.exe --serve-cloud`) against `signaling-server/` and `browser-client/` uncovered **four genuine production defects** that simulated-only tests had missed:

1. **Windows Host C# `SignalingClient` JSON `null` Properties Rejected by Signaling Server Zod Schema:**
   - **Symptom:** Windows Host connected over WebSocket to `signaling-server`, sent `register`, and silently hit the `10s` `AUTH_TIMEOUT` (`4001`).
   - **Root Cause:** `SignalingEnvelope` in C# serialized unset nullable properties as `"to": null`, `"nonce": null`, etc., while `EnvelopeSchema` in `signalingHub.ts` used `.optional()` (which rejects `null`). Additionally, `SignalingClient.ReceiveLoopAsync` silently ignored `"error"` envelopes.
   - **Fix Applied:** Added `DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull` and `"error"` envelope logging in `host-windows/src/AnyRemote.Network/Signaling/SignalingClient.cs`, AND hardened `EnvelopeSchema` in `signaling-server/src/ws/signalingHub.ts` with `.nullish()` for backward compatibility.
2. **HPKE `info` Domain-Separation Mismatch Between Windows C# and Browser TypeScript:**
   - **Symptom:** `HostSessionCoordinator.HandleSessionOfferAsync` threw `AuthenticationTagMismatchException` when decrypting `session_offer` sealed by `browser-client`.
   - **Root Cause:** Windows `DeviceIdentity.SealEnvelope` passes `info: "anyremote-signaling-v1"u8`, whereas `browser-client/src/crypto/hpke.ts` defaulted `info` to empty bytes (`new Uint8Array(0)`). Both `browser_e2e` peers previously shared the same default, hiding the bug.
   - **Fix Applied:** Updated `browser-client/src/crypto/hpke.ts` (`DEFAULT_HPKE_SIGNALING_INFO = utf8Encode('anyremote-signaling-v1')`) so browser HPKE envelopes match Windows C# and Android Dart byte-for-byte.
3. **`PairingManager` Rejecting Browser `WEB-...` Device Prefix + Missing WS `pair_request`:**
   - **Symptom:** `PairingManager.ValidatePairingRequest` hardcoded `"MOB"` prefix derivation, and `PairingPage.tsx` only saved trust links to SQLite via REST without delivering `pair_request` over WebSocket to update the Windows Host's `DpapiTrustStore`.
   - **Fix Applied:** Mapped `platform == "web"` -> `"WEB"` in `host-windows/src/AnyRemote.Core/Security/PairingManager.cs`, added `sendWsPairRequest` in `browser-client/src/rtc/remoteSessionManager.ts`, and invoked it in `PairingPage.tsx` when the target host is online.
4. **`HostSessionCoordinator` Missing Immediate `session_terminate` Signaling Handler:**
   - **Symptom:** Clicking `Disconnect` in `browser-client` sent WebSocket `session_terminate`, which the Windows Host ignored until ICE/DTLS timed out.
   - **Fix Applied:** Added `case "session_terminate":` validation (`SessionId` + `PeerDeviceId` match -> `TerminateActiveSessionAsync()`) in `host-windows/src/AnyRemote.Network/Session/HostSessionCoordinator.cs`. Immediately releases held keys/buttons (`ReleaseAllInputs()`) and closes capture cleanly.
