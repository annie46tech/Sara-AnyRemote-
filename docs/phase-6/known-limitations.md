# Sara (AnyRemote) — Known Limitations (`0.2.0-beta.1`)

This document records verified platform constraints and untested surfaces honestly so beta users and operators have zero false expectations.

---

## 1. Platform & Testing Boundaries

| Area | Current Limitation | Planned Resolution |
| --- | --- | --- |
| **Physical Android Phone Field Verification** | Physical handset testing was not executed (`adb devices -l` attached count = `0`). Only Android Emulator (`Medium_Phone_API_36.1`) + unit/widget tests (`13/13`) are verified. | Validate `app-release.apk` on physical Android 11–15 hardware over Wi-Fi and cellular networks. |
| **Windows Code Signing (`Authenticode: NotSigned`)** | `AnyRemote-Host-Setup-0.2.0-beta.1.exe` triggers Windows SmartScreen warnings if downloaded publicly because no commercial OV/EV code-signing cert is applied locally. | Acquire OV/EV certificate, sign inner EXE + Inno Setup installer, and refresh SHA-256 before public hosting. |
| **Browser Engine Coverage (Chromium Only)** | End-to-end WebRTC testing ran exclusively on headless Chromium (system Google Chrome). Firefox and Safari / iOS WebKit were **not tested** locally because Playwright engine binaries for them are absent. | Verify H.264 SDP negotiation, `RTCDataChannel` input delivery, and fullscreen pointer behavior on Firefox & Safari before declaring cross-browser GA. |
| **Multi-Carrier WAN / Symmetric NAT Relay** | `IceConfigProvider` and Coturn `turnserver.conf` are tested locally with ephemeral HMAC-SHA1 tokens, but a live internet Coturn VPS has not been provisioned or tested across real ISP/4G/5G NATs. | Provision staging VPS + TLS certs (`turns:5349`) and measure real STUN vs TURN connection times and bitrates. |
| **iOS / macOS / Linux Support** | Windows 10/11 (x64) is the only supported desktop host. Android + Web browsers are supported clients; iOS (`TestFlight`) is `Coming Soon`. | Roadmap items after `0.2.0-beta.1` stabilization. |
| **Browser Client Touchpad / Mobile Browser** | `browser-client/` focuses on desktop keyboard + direct mouse (`pointerMode: 'direct' \| 'touchpad'`) inside Chromium desktop viewports. Mobile touch-screen gestures on mobile Safari/Chrome remain unverified. | Field-test touch gesture translation or direct users to native Android client. |
| **Multi-Monitor Switching UX** | Windows Host WGC enumerates displays safely with Per-Monitor DPI v2 awareness, capturing primary display (`1728x1080` verified); interactive live monitor-switcher HUD in browser/mobile is basic. | Add explicit monitor selector envelope on control DataChannel. |
| **Audio Streaming & Clipboard Sync Scope** | Focus of `0.2.0-beta.1` is low-latency hardware H.264 video + encrypted binary input (`MouseAbs`, `MouseButton`, `MouseWheel`, `KeyEvent`) + optional text clipboard sync. System audio forwarding is not enabled in the beta release. | Evaluate Opus audio track negotiation post-beta. |
| **Browser Client Keystore Storage (`IndexedDB`)** | Browser identity private keys reside in origin-scoped `IndexedDB` rather than a hardware TPM/DPAPI enclave; clearing site data rotates the `WEB-XXXX-XXXX` device identity (requiring re-pairing). | Clearly documented in Settings; user can reset identity intentionally at any time. |
| **Single-Instance SQLite Signaling** | `signaling-server` stores state in local WAL SQLite with an in-memory WebSocket connection registry, intended for single-node beta scale (`< 2,000` concurrent online devices). | Migrate repository interface to PostgreSQL + Redis pub/sub for multi-region HA. |
