# Sara (AnyRemote) — Connection Diagnostics & Status Guide

**Phase:** 11 — Zero-Cost Deployment & Connectivity Optimization  
**Applies To:** Windows Host Tray, Android Client, and Sara Browser Console

---

## 1. User-Facing Connection State Matrix

Across Phase 11 updates in [remoteSessionManager.ts](file:///G:/Anydesk/browser-client/src/rtc/remoteSessionManager.ts), [RemoteSessionPage.tsx](file:///G:/Anydesk/browser-client/src/pages/RemoteSessionPage.tsx), [remote_session_controller.dart](file:///G:/Anydesk/mobile-client/lib/core/webrtc/remote_session_controller.dart), and [MainViewModel.cs](file:///G:/Anydesk/host-windows/src/AnyRemote.TrayApp/ViewModels/MainViewModel.cs), Sara clearly separates each failure or session state without exposing sensitive keys or tokens:

| State Shown in UI | Trigger Condition | Diagnostic Meaning & Next Step |
| :--- | :--- | :--- |
| **Server unavailable** | Signaling HTTP / WebSocket connection refused or `10s` handshake timeout | Local or configured signaling server is stopped, unreachable over Wi-Fi/firewall, or endpoint URL mismatches port. |
| **Authentication failed** | Invalid/expired JWT (`401`) or rejected Ed25519 challenge signature | Re-sign in on Browser Console or verify local Ed25519 device identity integrity. |
| **Host offline** | Signaling returns `PEER_OFFLINE` / `TARGET_UNAVAILABLE` | Target Windows Host is shut down, disconnected from signaling, or sleeping. |
| **Host awaiting approval** | `session_offer` sent; waiting `> 3.5s` for Windows Host SDP `session_answer` | Windows Host (`RequireSessionConfirmation=true`) is waiting for local user confirmation dialog or tray approval. |
| **Pairing required / Device not trusted** | `NO_TRUST_LINK` or `DEVICE_REVOKED` / missing trust entry | Client must pair via QR URI or 6-digit SAS code (or owner re-pair after prior device revocation). |
| **Direct connection established** | Succeeded WebRTC `candidate-pair` reports `Direct LAN (host)` or `P2P STUN (srflx)` | Screen frames & inputs travel directly peer-to-peer with DTLS-SRTP; zero relay bandwidth used. |
| **TURN relay required but unavailable** | ICE / `PeerConnection` transitions to `failed` when zero `turn:`/`turns:` servers are configured | Peers are behind symmetric carrier NAT (CGNAT) or strict UDP firewall blocking P2P/STUN, and no zero-cost TURN relay is active. |
| **Reconnecting...** | `connectionState === 'disconnected'` | Held keys released immediately (`ReleaseAllInputs()`); automatic ICE restart attempted. |
| **Session terminated** | Explicit disconnect, `pagehide`, host stop, or `4003` revocation | DataChannels closed cleanly, Win32 held keys reset (`ActiveKeys=0`), video stream released. |

---

## 2. Diagnostic Log & Secret Redaction Policy

- All client logs, HTTP error banners, and tray log exports exclude plaintext passwords, JWTs, refresh tokens, Ed25519/X25519 private keys, pairing secrets, and TURN shared secrets.
- Browser Console keeps tokens strictly in JavaScript heap memory (`localStorage` = `0`).
