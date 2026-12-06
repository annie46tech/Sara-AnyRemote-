# Sara (AnyRemote) — Phase 4 Cross-Network & Integration Testing Results

**Audit Principle:** Every row below distinguishes **Verified (Automated/Local)** from **Not Verified — Pending External Cloud Infrastructure & Physical Phone**. Zero cross-carrier or external NAT claims are fabricated.

---

## 1. Ten-Scenario Assessment Matrix

| # | Scenario | Status | Direct Evidence / Reason if Pending |
| --- | --- | --- | --- |
| 1 | Windows Host & Android Client on same Wi-Fi (LAN) | **Verified (Emulator LAN in Milestone 2; Client Tests Re-Verified)** | Verified end-to-end WebRTC (`1728×1080`, `22 FPS`, `2.0 Mbps`, `2 ms RTT`) against Emulator; `AnyRemote.Tests` (`25/25`) & Flutter (`13/13`) pass. Physical phone Wi-Fi remains pending (`adb devices` empty). |
| 2 | Windows Host on Wi-Fi & Android on mobile data | **Pending (Requires External Cloud Host + Physical Phone)** | No physical Android SIM handset connected and no public cloud signaling/TURN VM provisioned yet (per cost approval boundary). |
| 3 | Devices on different Wi-Fi networks | **Pending (Requires External Cloud Host + Two Networks)** | Code & Docker/Coturn templates prepared; real two-NAT external test requires provisioned cloud node. |
| 4 | Direct peer-to-peer WebRTC & STUN config | **Partially Verified (Code + Local Loopback + Config)** | `RemoteDesktopSession.cs` multi-URL ICE & `ConnectivityProfile.buildWebRtcIceServers()` verified via unit/loopback suites; internet STUN traversal awaits external node. |
| 5 | TURN relay fallback (`coturn` HMAC-SHA1) | **Partially Verified (Server Credential Minting + Client Merge; Live Relay Pending)** | `signaling.test.ts` verified server-side Coturn HMAC-SHA1 credential minting & injection onto `session_offer`; `turnserver.conf` ready, Docker/Coturn not installed locally. |
| 6 | Temporary network disconnection & recovery | **Verified in Automated Harness** | `SignalingClient.cs` exponential backoff, `RemoteSessionController` `RequestIceRestart`, and WS reconnection (`4008`/`4009`) verified; real cellular drop field test pending. |
| 7 | Server restart during idle periods | **Verified (SQLite Persistence Integration Test)** | `signaling.test.ts` confirmed users, trusted links, and replay nonces survive `app.close()` -> cold reboot on same SQLite DB. |
| 8 | Authentication failure rejection | **Verified (`signaling.test.ts` + Client Suites)** | Invalid `Ed25519` signatures (`INVALID_SIGNATURE`), stale timestamps, wrong device IDs (`DEVICE_ID_MISMATCH`), and wrong passwords (`401`) cleanly rejected and audited. |
| 9 | Revoked device attempting reconnection | **Verified (`signaling.test.ts`)** | `POST /api/v1/devices/:id/revoke` immediately closes open WS (`4003`), terminates active sessions, and blocks subsequent reconnects (`DEVICE_REVOKED`). |
| 10 | Multiple concurrent sessions | **Verified (`signaling.test.ts`)** | Two independent pairs (`PC-1`/`Mob-1` and `PC-2`/`Mob-2`) exchanged `session_offer` concurrently while cross-pair `ice_candidate` injection returned `UNAUTHORIZED_SESSION`. |
