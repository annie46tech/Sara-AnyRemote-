# Sara (AnyRemote) — Android Physical-Device Readiness & Test Report (`0.2.0-rc.1+3`)

**Audit Date:** 2026-12-07  
**Physical Device Status:** **PENDING (No Physical Device Connected)** — `adb devices -l` returned zero attached devices.  
**Emulator Note:** Emulator verification (`Medium_Phone_API_36.1`) occurred in Phases 1–2 only and is **explicitly excluded** from physical-device claims.

---

## 1. Source & Runtime Readiness Audit (`mobile-client/`)

| Audit Area | Verified Source Implementation | Readiness Verdict |
| --- | --- | --- |
| **Build & Release Signing** | `android/app/build.gradle.kts` loads externalized `key.properties` / `ANYREMOTE_KEYSTORE_*` env vars (fail-closed if absent); `applicationId = com.anyremote.anyremote_mobile`, `minSdk = 24`. Keystore excluded in `.gitignore`. | **Ready** |
| **Permissions** | `AndroidManifest.xml`: `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `CHANGE_WIFI_MULTICAST_STATE` (mDNS), `CAMERA` (QR optional via `required="false"`), `WAKE_LOCK`. | **Ready** |
| **Cleartext Policy** | `android:usesCleartextTraffic="true"` enabled exclusively so Phase 1 LAN Wi-Fi (`ws://192.168.x.x:47832/ws`) works. `connectivity_config.dart` enforces `wss://` in `cloudStaging` and `production` presets. | **Verified** |
| **Lifecycle & Input Safety** | `RemoteControlScreen` implements `WidgetsBindingObserver`; `didChangeAppLifecycleState` unconditionally calls `_releaseAllStickyModifiers()` and `_sessionCtrl.releaseAllHeldKeys()` on `paused`, `inactive`, or `detached`. | **Code Verified** |
| **Wake Lock & Battery** | `WakelockPlus.enable()` runs on session connect and `WakelockPlus.disable()` runs inside `_cleanupConnectionOnly()`. | **Code Verified** |
| **Network Transition / ICE Restart** | `RemoteSessionController` handles `RTCPeerConnectionStateDisconnected` and `Failed` by clearing held keys and issuing `requestIceRestart()` (`ice_restart` HPKE envelope). Background Doze OS socket suspension relies on ICE restart or user `Reconnect`. | **Code Verified (Field Pending)** |
| **Multi-Screen Aspect Scaling** | `TouchCoordinateMapper.computeContainedVideoRect()` dynamically fits arbitrary viewport aspect ratios (`BoxFit.contain`) + pinch-zoom/pan before normalizing `0..65535`. | **Unit Verified** |
| **Static & Unit Suite** | `flutter analyze` (`0` issues); `flutter test` (`13/13` pass covering `WireCodec`, HPKE, Ed25519, `SignalingEnvelope`, `TouchCoordinateMapper`, `WindowsKeyMap`, widget UI). | **Pass (Unit/Static)** |

---

## 2. Mandatory Physical Android Field Test Procedure (Pre-Beta Sign-Off Checklist)

Execute on at least two physical Android devices (e.g., Android 11–15 phones on Wi-Fi 5/6 and 4G/5G cellular):

1. **Install & Permissions:**
   - Install signed `AnyRemote-Android-0.2.0-rc.1+3.apk` via `adb install -r`. Confirm release signature v2/v3, clean launch, and runtime Camera prompt only upon opening QR Scanner.
2. **LAN Discovery & Pairing:**
   - Verify mDNS discovers Windows Host on same Wi-Fi without AP isolation; pair via QR scan and compare 6-digit SAS visually between phone and Windows tray.
3. **Interactive Control & MediaCodec Hardware Decode:**
   - Open Notepad on Windows Host; test pointer move, left/right tap clicks, two-finger scroll, Unicode/IME typing, sticky `Ctrl`/`Alt` toggles, fullscreen immersive mode, and portrait ↔ landscape rotation.
   - Verify HUD decoder FPS, RTT, packet loss (`< 1%`), and MediaCodec hardware decoder name in logs (`[AnyRemote] Stats:`).
4. **Network Interrupt & Backgrounding:**
   - Hold a key (`Shift`), press Home button to background app (`AppLifecycleState.paused`) -> verify Windows releases key immediately (`ReleaseAllInputs()`).
   - Toggle Airplane Mode / Wi-Fi ↔ 5G for 10s -> verify ICE restart recovers or clean error UI allows one-tap reconnect without crash or ANR.
5. **Thermal / Battery & Unpair:**
   - Stream active session for 15 minutes monitoring device skin temperature/battery drain; disconnect cleanly (`session_terminate`) and verify `WAKE_LOCK` releases.
