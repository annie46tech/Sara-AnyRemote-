# Sara (AnyRemote) — WebRTC & NAT Traversal Audit

**Phase:** 11 — Zero-Cost Deployment & Connectivity Optimization  
**Code Changes Verified:** [remoteSessionManager.ts](file:///G:/Anydesk/browser-client/src/rtc/remoteSessionManager.ts), [RemoteSessionPage.tsx](file:///G:/Anydesk/browser-client/src/pages/RemoteSessionPage.tsx), [remote_session_controller.dart](file:///G:/Anydesk/mobile-client/lib/core/webrtc/remote_session_controller.dart), [RemoteDesktopSession.cs](file:///G:/Anydesk/host-windows/src/AnyRemote.Network/Session/RemoteDesktopSession.cs)

---

## 1. Phase 11 WebRTC Improvements Implemented

1. **Selected Candidate-Pair Type Resolution (Browser & Android):**
   - Previously, `remoteSessionManager.ts` checked whether *any* remote/local candidate had `candidateType === 'relay'`, rather than inspecting the *active succeeded candidate-pair*.
   - **Updated:** Added pure helper `resolveIcePathFromStats(stats)` in [remoteSessionManager.ts](file:///G:/Anydesk/browser-client/src/rtc/remoteSessionManager.ts) (and matching lookup in [remote_session_controller.dart](file:///G:/Anydesk/mobile-client/lib/core/webrtc/remote_session_controller.dart)) reading `candidate-pair` (`nominated == true || state == 'succeeded'`) -> `localCandidateId` / `remoteCandidateId` -> classifying **`Direct LAN (host)`**, **`P2P STUN (srflx)`**, **`Peer Reflexive (prflx)`**, or **`TURN Relay (relay)`** cleanly in the UI telemetry HUD.
2. **Negotiation Timeouts & Host Approval Visibility (Browser & Android):**
   - Added deterministic non-hanging negotiation timers: after **`3.5 s`** awaiting SDP answer, status smoothly updates to `"Host awaiting approval — confirm session on Windows Host if prompted..."`; after **`20 s`** without answer, cleanly aborts with `"Timed out waiting for Windows Host response. Confirm Sara Host is online and paired."` and releases all held inputs.
   - All negotiation timers clear deterministically on `session_answer`, `session_rejected`, `session_terminate`, and `disconnect()`.
3. **Explicit TURN-Unavailable Diagnostic Classification:**
   - Added `classifySessionError(raw, hasTurnServer)` in Browser & `classifyConnectionError(raw, hasTurnServer)` in Android.
   - Tracks `hasTurnServer` from merged ICE servers (`/^turns?:/i`). If `pc.connectionState === 'failed'` or `pc.iceConnectionState === 'failed'` without a TURN server, Sara explicitly reports: **`"TURN relay required but unavailable — direct P2P/STUN could not traverse NAT and no free TURN relay is configured."`**
4. **ICE Restart & Focus/Disconnect Safety:**
   - `onconnectionstatechange === 'disconnected'` triggers `releaseAllHeldInputs()` + `pc.restartIce()` (`ice_restart` HPKE envelope -> Host `AcceptIceRestartOfferAsync`).

---

## 2. Public STUN Assessment & Strict Zero-Trust Relay Boundary

| Public STUN Endpoint | Cost / Auth | Real Capability | Limitations Explicitly Disclosed |
| :--- | :--- | :--- | :--- |
| **`stun:stun.l.google.com:19302`** | Free / Unauthenticated UDP | Discovers external reflexive IP:port (`srflx`) across endpoint-independent / full-cone NATs (~15–30 ms RTT) | **No media relay (`relay`)**; **fails on symmetric NAT / strict corporate UDP blocks**; rate-limited under heavy automated bursts. |
| **`stun:stun.cloudflare.com:3478`** | Free / Unauthenticated UDP/TCP | Global Anycast public STUN endpoint for NAT mapping discovery | **STUN only without Cloudflare Realtime TURN paid credentials**; cannot relay symmetric CGNAT traffic alone. |

**Strict Safety Policy Maintained:**
- Sara **never silently routes media through unknown third-party public TURN relays** (which could intercept metadata or inject unreliable relay bottlenecks).
- Sara **never embeds private TURN secrets** in Windows, Android, or Browser code.
- **No false claim of universal WAN traversal:** Without an operator-funded Coturn server, only LAN (`host`) and permissive P2P (`srflx`) paths work; restrictive cellular/enterprise NATs trigger the explicit TURN-unavailable message above.

---

## 3. Observed ICE Candidate Types Tested Locally

- **`lan_connectivity_test.mjs` (`192.168.1.35` DHCP LAN):** Connected at `1728x1080`, HUD reported **`Direct LAN (host)`**, zero console/page errors.
- **`real_windows_browser_e2e.mjs` / `browser_compat_matrix.mjs` (`127.0.0.1` loopback):** Connected across Chrome, Edge, and Firefox 159 (`1728x1080`, `LanDirect`), verifying `Host` + WebRTC DTLS-SRTP + binary DataChannels cleanly.
- **`srflx` / `relay` across disparate public ISPs:** **Not Tested** (blocked under zero-spend non-VPS policy).
