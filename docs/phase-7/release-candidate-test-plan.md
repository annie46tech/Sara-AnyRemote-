# Sara (AnyRemote) — Release Candidate Test Plan (`0.2.0-rc.1`)

**Scope:** End-to-end validation matrix across Windows Host, Android Client, Browser Console, Signaling Server, and Official Website.

---

## 1. Automated Verification Tracks

| Track | Command / Harness | Assertion Scope | Classification |
| --- | --- | --- | --- |
| **T1 — Windows Host Unit, Crypto & Loopback WebRTC** | `dotnet test AnyRemote.Tests.csproj` | Crockford ID, RFC 9180 HPKE Appendix A.2, `WireCodec` canonical vectors, DPAPI TrustStore, `PairingManager`, `ReplayProtector`, SAVPF WebRTC, DXGI monitors, AMD AMF/SW H.264 encode | Hardware + Real Local Loopback |
| **T2 — Signaling Server API, WS Origin & Backup/Restore** | `npm run typecheck && npm test && npm run build` | Auth/scrypt, JWT refresh rotation & replay, pairing gates, revocation `4003`, CSWSH disallowed `Origin`, Coturn HMAC-SHA1, hot `WAL` SQLite `backupTo` restore, third-party `session_terminate` blocking | Real Local Service (`Fastify` + `node:sqlite`) |
| **T3 — Browser Console Unit & Security** | `npm run typecheck && npm test && npm run build` | `WEB-` identity, HPKE `"anyremote-signaling-v1"` seal/open, `WireCodec` encode/decode & malformed bounds, QR Ed25519 verify/tamper, pointer/key mapping, HTTPS/WSS validation, empty `localStorage`, React XSS escaping | Unit / `vitest` |
| **T4 — Multi-Browser Compatibility E2E** | `node e2e/browser_compat_matrix.mjs` | Chrome, Edge, Firefox 159, WebKit 27.2 against real `AnyRemote.LiveVerify.exe` + `signaling-server/` across auth, QR+SAS, WebRTC video, input, disconnect, reconnect, refresh | Real Local Windows Host + Real Browsers |
| **T5 — Performance & 5-Cycle Stress** | `node e2e/perf_and_stability_e2e.mjs` | 5 consecutive `1080p@60` cycles + 2 `720p@30` downscaled cycles tracking TTFF, disconnect ms, FPS, bitrate, RTT, `ActiveKeys=0`, `WorkingSet64`, CPU ms | Real Local Windows Host + Chromium |
| **T6 — Simulated TURN/Revocation E2E** | `node e2e/browser_e2e.mjs` | Ephemeral TURN secret non-exposure in DOM + UI revocation workflow | Real `signaling-server` + Chromium + Simulated Host |
| **T7 — Android Static & Unit Suite** | `flutter analyze && flutter test` | Dart protocol vectors, WebSocket signaling challenge, `TouchCoordinateMapper`, widget rendering | Static + Unit Only |
| **T8 — Website & Live CDN Audit** | `npm test` + Playwright audit against `https://sara-anyremote-site.vercel.app` | 9 routes, security headers, `0 px` mobile overflow, `Coming Soon` enforcement | Unit + Live Vercel CDN |

---

## 2. Explicit Exit Criteria for Private Beta

1. Zero failing automated checks across T1, T2, T3, T6, T7, T8.
2. Chrome, Edge, and Firefox cleanly render live Windows desktop streams (`> 0x0`) and dispatch inputs end-to-end (T4); unsupported browser environments fail gracefully without unhandled errors.
3. Zero stuck keys/buttons (`ActiveKeys=0 ActiveButtons=None`) across repeated connect/disconnect cycles (T5).
4. All `0.2.0-rc.1` installers/bundles built with verified SHA-256 digests and honest signing/testing disclosures (no public download links exposed).
