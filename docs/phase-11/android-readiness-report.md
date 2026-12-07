# Sara (AnyRemote) — Android Device Readiness & Architecture Audit

**Phase:** 11 — Zero-Cost Deployment & Connectivity Optimization  
**Physical Android Hardware Status:** **Pending (`0` physical Android phones connected via `adb devices -l` — Not Tested on physical handset)**  
**Automated Dart Verification:** `flutter analyze` (`No issues found!`), **`14 / 14` `flutter test` cases Passed**

---

## 1. Permission & `AndroidManifest.xml` Audit

Reviewed [AndroidManifest.xml](file:///G:/Anydesk/mobile-client/android/app/src/main/AndroidManifest.xml):
- **Minimal Privilege Footprint Verified:**
  - `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`: Required for LAN/WSS signaling and WebRTC connectivity diagnostics.
  - `CHANGE_WIFI_MULTICAST_STATE`: Scoped strictly to mDNS `_anyremote._tcp.local` local LAN discovery.
  - `CAMERA` (`uses-feature android:required="false"`): Requested at runtime only for QR pairing screen; optional because manual 6-digit pairing works without camera hardware.
  - `WAKE_LOCK`: Used cleanly via `WakelockPlus.enable()` / `disable()` during active remote sessions (`RemoteSessionController._cleanupConnectionOnly`).
  - **No excessive privacy permissions:** Zero SMS, Call Log, Contacts, Background Location (`ACCESS_BACKGROUND_LOCATION`), or Accessibility Abuse permissions requested.
  - **`usesCleartextTraffic="true"` Note:** Retained intentionally ONLY to permit `LanOnly` RFC 1918 local WebSocket (`ws://192.168.x.x`) connections while [connectivity_config.dart](file:///G:/Anydesk/mobile-client/lib/core/config/connectivity_config.dart) enforces `wss://` in `cloudStaging` and `production` profiles.

---

## 2. Lifecycle, Network Transition, Performance & Input Review

| Area | Inspected Module | Phase 11 Findings & Improvements |
| :--- | :--- | :--- |
| **Lifecycle & Wakelock** | [remote_session_controller.dart](file:///G:/Anydesk/mobile-client/lib/core/webrtc/remote_session_controller.dart) | `ref.onDispose` invokes `_cleanupEverything()` (`disconnect(intentional: true)` + `renderer.dispose()`); `disconnect()` releases held keys, sends `session_terminate`, closes DataChannels/PeerConnection/Signaling, clears video texture, and calls `WakelockPlus.disable()`. |
| **Network Transitions & ICE Restart** | `RemoteSessionController.connect` (`onConnectionState`) | `RTCPeerConnectionStateDisconnected` releases held keys and invokes `requestIceRestart()`. **Added in Phase 11:** 3.5s host-approval hint timer, 20s answer timeout cleanup, and explicit `classifyConnectionError(..., hasTurnServer)` distinguishing missing TURN relays vs server offline vs host offline. |
| **Video Rendering & Adaptive Decode Stats** | `RemoteSessionController._startStatsPolling` | Prefers H.264 (`_preferH264Codec`), computes decoder FPS, packet loss %, RTT ms, and hardware `decoderImplementation`. **Updated in Phase 11:** Parses `candidate-pair` + `local-candidate`/`remote-candidate` to display live `LAN Direct`, `P2P STUN`, or `TURN Relay` labels accurately. |
| **Touch & Keyboard Mapping** | `touch_and_widget_test.dart` (`14/14` verified) | Verified `BoxFit.contain` letterboxing inverse transform, pinch-to-zoom coordinate math, and Windows Virtual-Key/ScanCode mapping cleanly. |

---

## 3. Remaining Physical Hardware Validation Required

Per strict reporting rules, **unit and emulator results never substitute for physical OEM verification**. Before broad Android distribution:
- Run the signed APK (`0.2.0-rc.1+3` / `0.2.0-rc.2`) on at least two physical Android devices (`Android 12–15`, Snapdragon/MediaTek/Tensor) covering cold install, camera QR focus, MediaCodec 1080p hardware decode, background/Doze resume, and Wi-Fi ↔ 4G/5G handoff.
