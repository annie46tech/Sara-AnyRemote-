# Sara (AnyRemote) — Real-World Network & Multi-Path Test Report

**Audit Date:** 2026-12-07  
**External WAN Cloud Status:** No unapproved VPS or Coturn server was provisioned; WAN cellular/symmetric NAT scenarios are explicitly marked **Not tested**.

---

## 1. Strict Evidence Classification Matrix

| Network Scenario | Classification | Actual Execution & Observations |
| --- | --- | --- |
| **Loopback / Local Signaling Relay (`127.0.0.1`) ↔ Real Windows Host (`WGC + AMF H.264 + SIPSorcery`) ↔ Chrome / Edge / Firefox** | **Real local service verified + real hardware desktop video** | **PASS** — `1728x1080` (`57–60 FPS`, `1 ms` RTT) and scaled `1152x720` (`27–29 FPS`, `1 ms` RTT), Ed25519 QR + SAS, binary mouse/keyboard, disconnect & reconnect (`412–529 ms`). |
| **Coturn HMAC-SHA1 Ephemeral Credential Generation (`turnserver.conf` / `IceConfigProvider`)** | **Real local service verified** (`signaling.test.ts` + `browser_e2e.mjs`) | **PASS** — Time-limited `300s` HMAC-SHA1 credentials injected onto `session_offer`, secret never exposed to clients. |
| **Client Connectivity Environments (`LanOnly` / `LocalDev` / `CloudStaging` / `Production`)** | **Unit + Interop Verified** (`AnyRemote.Tests` + `flutter test` + `protocol_crypto_ui.test.tsx`) | **PASS** — Strict `wss://`/`https://` enforcement outside `localDev`. |
| **Same Wi-Fi LAN Discovery (mDNS + Android)** | **Emulator verified in Phase 2 only; Physical handset Pending (`0` devices)** | Android emulator LAN verified previously; **physical handset Wi-Fi Not tested**. |
| **Different Wi-Fi Networks / Wi-Fi ↔ 4G/5G Mobile / Symmetric NAT / Live Coturn Fallback** | **Not tested** | Blocked pending approved staging VPS + TLS Caddy + live Coturn host. |
| **Live WebSocket Interruption & ICE Restart (`AcceptIceRestartOfferAsync`)** | **Real local host loopback verified** (`AnyRemote.Tests`) | **PASS** — Calls `ReleaseAllInputs()`, regenerates answer SDP, and keeps session safe without stuck modifiers. |
