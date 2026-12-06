# Sara (AnyRemote) — External WAN, Carrier NAT & Coturn Validation Plan

**Phase:** 9 — External Pilot Enablement & Production Infrastructure  
**Current Execution Status:** **Not Tested Live (`Not Tested` — Pending Approved VPS + Coturn Node)**  
**Local Prerequisite Verification:** Ephemeral HMAC-SHA1 TURN minting, TTL expiry, and P2P/Loopback WebRTC pipelines **Verified (`PASS`)**

---

## 1. Honest Boundary Statement

No cloud VPS or external Coturn server has been rented or provisioned without operator spending approval. Therefore:
- **Real cross-carrier WAN NAT traversal (`Home Wi-Fi ↔ 4G/5G CGNAT ↔ Coturn Relay`) has NOT been tested live.**
- Passing local tests (`browser_e2e.mjs`, `real_windows_browser_e2e.mjs`, `browser_compat_matrix.mjs`, `reliability_drill.mjs`) prove protocol correctness, Signaling WebSocket/HPKE sealing, DTLS-SRTP media, and ICE config wiring over localhost/LAN (`host` / `srflx` candidates), **not external ISP packet loss, symmetric carrier NATs, or Coturn relay throughput**.

This plan defines the mandatory **Day-1 External Staging Test Gate** to execute immediately once the operator approves and provisions the staging VPS + domain.

---

## 2. Test Scenarios to Execute Upon VPS Provisioning

| ID | Network Path Scenario | Clients Involved | Expected Candidate / Transport | Pass Criteria | Current Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **WAN-01** | **Home Fiber Wi-Fi ↔ Same LAN / Hairpin** | Windows Host (Home Wi-Fi) ↔ Android / Browser | `host` or `srflx` (`p2p_stun`) | Video <= `1080p60` / <= `100 ms` glass-to-glass; direct DTLS-SRTP | **Not Tested** |
| **WAN-02** | **Home Wi-Fi (Full-Cone NAT) ↔ External Mobile Hotspot (Laptop Browser)** | Windows Host (Home Fiber) ↔ Browser on Phone Hotspot | `srflx` (`p2p_stun`) or `relay` fallback | Connects `< 5 s`; zero DTLS handshake failures; smooth mouse/keyboard | **Not Tested** |
| **WAN-03** | **Symmetric NAT / Restricted Corporate Firewall (UDP Blocked -> Forced `turns:5349`)** | Windows Host ↔ Client with outbound UDP blocked (`relay`-only / `iceTransportPolicy: 'relay'`) | **`relay` (`turn_tls` over TCP `5349` or UDP `3478`)** | Coturn relays SRTP/SCTP cleanly; host bitrate stays within `max-bps=3145728`; session survives > 10 min | **Not Tested** |
| **WAN-04** | **Physical Android Phone on 4G/5G Carrier Data ↔ Windows Host at Home** | Signed `0.2.0-rc.1+3` APK ↔ Windows Host | `srflx` / `relay` (`turn_udp` or `turn_tls`) | Remote screen renders, touch taps/gestures inject Win32 events, zero crash on background/resume | **Not Tested** |
| **WAN-05** | **Mid-Session Wi-Fi → 4G/5G Handoff (ICE Restart Recovery)** | Physical Android or Tethered Laptop ↔ Windows Host | Initial `host`/`srflx` -> post-handoff `relay`/`srflx` | ICE restart recovers video within `< 8 s`; no stuck keys (`ReleaseAllInputs()` triggers on disconnect/stall) | **Not Tested** |
| **WAN-06** | **TURN Credential Expiry & Refresh** | Browser / Windows Host requesting `/api/v1/sessions/ice-config` after `turnTtlSeconds` (`300s`) | Fresh HMAC-SHA1 credential issued | Old TURN credential rejected after expiry; active session / reconnect obtains fresh credential via JWT | **HMAC TTL Unit-Tested (`PASS`); Live Coturn Exchange Not Tested** |

---

## 3. Exact Staging Diagnostic Commands (After VPS Provisioning)

1. **Confirm Coturn UDP/TLS Port Reachability & Allocation Logs:**
   ```bash
   docker compose -f infra/docker-compose.yml logs -f coturn
   # Expect: session creation on 3478/5349, ZERO 'denied peer' alerts during normal sessions, ZERO plaintext secret logs.
   ```
2. **Confirm Trickle ICE & Candidate Type in Browser Console:**
   - Open `chrome://webrtc-internals` on the external tester browser during an active session.
   - Verify `candidate-pair` `state == "succeeded"` and record `local-candidate` / `remote-candidate` `candidateType` (`srflx` or `relay`) + RTT (`currentRoundTripTime`).
3. **Confirm Windows Host Telemetry & Input Release on Tear-Down:**
   - Capture host diagnostic log showing `[HOST_SESSION] Ended` and `ActiveKeys=0 ActiveButtons=None` across `WAN-01` through `WAN-05`.
4. **Confirm Signaling Server Metrics:**
   - Operator queries `GET /api/v1/metrics` and verifies `wsConnectionsCurrent`, `activeSessions`, `iceConfigRequestsTotal`, and `rateLimitRejectionsTotal == 0`.

---

## 4. Go / No-Go Criteria Before External Tester Invites

External pilot invitations remain **BLOCKED** until:
- `WAN-01` through `WAN-05` complete at least once on live VPS + Coturn with zero stuck inputs, `< 150 ms` WAN RTT (regional India `blr1`), and clean teardown (`ActiveKeys=0`).
- Coturn `max-bps` (`3 Mbps`) and `total-quota` (`200`) are observed holding under concurrent test load without CPU saturation (`< 70%` on 1 vCPU VPS).
