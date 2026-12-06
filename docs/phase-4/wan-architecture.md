# Sara (AnyRemote) — Phase 4 WAN Connectivity Architecture

**Branch:** `feature/phase-4-wan-connectivity`  
**Status:** Architecture, server APIs, Docker/Coturn configs, and client endpoint/ICE hooks implemented; live public cloud & Coturn VPS deployment awaiting user budget/infrastructure approval.

---

## 1. End-to-End WAN Topology

```mermaid
flowchart TB
    WEB["Official Website<br/>https://sara-anyremote-site.vercel.app<br/>(Vercel Static Edge CDN)"]
    PC["Windows Host (AnyRemote.TrayApp)<br/>HostSettings.ConnectivityMode<br/>Outbound WSS SignalingClient.cs"]
    MOB["Android Client (AnyRemote Mobile)<br/>ConnectivityProfile<br/>LanSignalingClient (Cloud/LAN) + Flutter WebRTC"]
    SIG["Sara Signaling Server (signaling-server/)<br/>HTTPS + WSS /ws + SQLite /data<br/>IceConfigProvider + Metrics"]
    TURN["Coturn STUN / TURNS Node<br/>UDP 3478 + TLS 5349<br/>Time-Limited HMAC-SHA1 Auth"]

    PC <-->|WSS Ed25519 + HPKE Envelopes| SIG
    MOB <-->|WSS Ed25519 + HPKE Envelopes| SIG
    PC <-.->|"Direct P2P DTLS-SRTP (STUN Host/Srflx)"| MOB
    PC <-.->|"Encrypted Relay Fallback (TURN TLS/UDP)"| TURN
    MOB <-.->|"Encrypted Relay Fallback (TURN TLS/UDP)"| TURN
    SIG -.->|"POST /api/v1/sessions/ice-refresh / session_offer"| MOB
    SIG -.->|"Injected IceServers in session_offer"| PC
```

---

## 2. Preserved Security Guarantees Across WAN

1. **Zero Public Inbound Windows Ports:** `SignalingClient.cs` maintains outbound-only `wss://` connections with jittered exponential backoff; Windows users do not configure router port forwarding.
2. **Untrusted Relay Blindness:** Coturn forwards opaque DTLS-SRTP RTP/SCTP packets; signaling forwards opaque RFC 9180 HPKE `sealedPayload` envelopes (`sdp_offer`, `sdp_answer`, `ice_candidate`, `ice_restart`).
3. **Dual Authorization Preserved:** Even when traversing cloud signaling & TURN relays, the host checks `device_trust_links`, verifies outer Ed25519 signatures, verifies remote SDP DTLS fingerprint, and enforces DataChannel `session_auth` before starting capture or `SendInput`.
4. **Failsafe Preserved:** `ReleaseAllInputs()` triggers on WebRTC disconnect, DataChannel close, ICE restart, and `session_terminate`.
