# Sara (AnyRemote) — Client Connectivity & Environment Profiles

**Windows Host:** `host-windows/src/AnyRemote.Core/Config/HostSettings.cs`, `RemoteDesktopSession.cs`, `HostSessionCoordinator.cs`  
**Android Client:** `mobile-client/lib/core/config/connectivity_config.dart`, `lan_signaling_client.dart`, `remote_session_controller.dart`, `app/providers.dart`

---

## 1. Environment Configuration Matrix

Default profile remains **`LanOnly`**, ensuring development builds never contact production infrastructure unintentionally.

| Environment | Windows `ConnectivityEnvironment` | Android `--dart-define=SARA_ENV=...` | Transport Requirement | Target Signaling Endpoint |
| --- | --- | --- | --- | --- |
| **LAN Only (Default)** | `LanOnly` | `lanOnly` | Local Wi-Fi mDNS + LAN WS | `ws://<host-lan-ip>:47832/ws` |
| **Local Dev** | `LocalDev` | `localDev` | Loopback `ws://` permitted; `wss://` supported | `ws://127.0.0.1:8787/ws` |
| **Cloud Staging** | `CloudStaging` | `cloudStaging` | **`wss://` strictly enforced** | `SARA_SIGNALING_WSS_URL=wss://staging...` |
| **Production** | `Production` | `production` | **`wss://` strictly enforced** | `SARA_SIGNALING_WSS_URL=wss://signal...` |

---

## 2. Windows Host Integration Details

- `HostSettings.ResolveEffectiveSignalingUrl()` validates scheme rules cleanly before `HostSessionCoordinator.Start()` dials outbound `SignalingClient`.
- `RemoteDesktopSession.InitializePeerConnection()` now expands multi-URL `IceServerDescriptor` arrays (`stun:` + `turns:` / `turn:`) and merges deduplicated `FallbackStunUrls`.
- Preserves existing `SignalingClient.cs` exponential backoff reconnection (`1s` -> `30s` with jitter) and `AcceptIceRestartOfferAsync` + `ReleaseAllInputs()` recovery.

## 3. Android Client Integration Details

- `ConnectivityProfile.buildWebRtcIceServers()` populates `createPeerConnection({'iceServers': ...})` with both server-injected TURN descriptors and fallback STUN URLs (replacing the prior hardcoded empty list).
- `LanSignalingClient.connectCloudAndAuthenticate()` sends `register`, completes `Ed25519` challenge-response, and pins target host public keys against locally stored `TrustedHost` entries so an untrusted server cannot substitute a rogue host identity.
- `RemoteSessionController.disconnect(intentional: true)` transmits `session_terminate` before shutting down local channels.
