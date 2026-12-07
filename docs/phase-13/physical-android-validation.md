# Sara (AnyRemote) — Phase 13 Physical Android Validation Report (`0.2.0-rc.2+4`)

**Phase:** 13 — Hardware Validation, Free Distribution & Release Readiness  
**Artifact Tested Locally:** [AnyRemote-Android-0.2.0-rc.2+4.apk](file:///G:/Anydesk/mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-rc.2+4.apk) (`105,270,926` bytes, SHA-256 `b813f2e86560d1c84fd0edd76f2cb8b51f97497e95b2ea4e2ba959232d59c4c4`)  
**Physical Android Hardware Status:** **PARTIAL PASS — `samsung SM-A166P` (Android 16 / SDK 36, `R9ZY20R1EJZ`) USB-ADB pairing, DTLS-SRTP WebRTC signaling & lifecycle verified; same-subnet Wi-Fi live video decoding pending phone `wlan0` enablement.**

---

## 1. Phase 13 Physical Device Test Results (`SM-A166P`)

| Property | Observed Hardware Value |
| :--- | :--- |
| **Manufacturer / Model** | `samsung` / `SM-A166P` (`Galaxy A16 5G`) |
| **Android OS / API** | Android `16` (`SDK 36`), `Physical size: 1080x2340` |
| **Package / Version** | `com.anyremote.anyremote_mobile` (`versionCode=4`, `minSdk=24`, `targetSdk=36`, `versionName=0.2.0-rc.2`) |
| **Cold Launch Timing** | `TotalTime: 1194 ms`, `WaitTime: 1218 ms`, Impeller Vulkan active |
| **Network State During Test** | `wlan0` interface `DOWN`; cellular `v4-rmnet0` (`192.0.0.4/32`) + USB `adb reverse tcp:47832` |

### Verified Checks on Physical Phone

1. **Streamed APK Install (`Success`):** `AnyRemote-Android-0.2.0-rc.2+4.apk` installed cleanly over USB ADB with APK Signature Scheme v2 verified (`true`).
2. **UI & Runtime `CAMERA` Permission:** Home screen (`Mobile ID: MOB-1BC4-S3DB`) and `Pair Windows PC` screen rendered cleanly with zero layout overflow; Android system permission prompt `"Allow AnyRemote to take pictures and record video?"` accepted (`While using the app`), and `6-Digit Code` tab navigated cleanly.
3. **Graceful Validation Handling:** Oversized port input (`47832832`) displayed SnackBar `Invalid argument(s): Invalid port 47832832` cleanly without crashing.
4. **End-to-End Physical Phone ↔ Windows Host Pairing & WebRTC DTLS-SRTP Handshake (`adb reverse`):**
   - Windows Host (`AnyRemote.LiveVerify --serve-mobile`, `PC-SX5W-70WX`) approved Ed25519/HPKE pairing: `[HOST_PAIR_APPROVE] Client=MOB-1BC4-S3DB (Android Phone/android) SAS=297349`.
   - LAN WebSocket client authenticated cleanly.
   - Phone generated `1754`-char SDP offer -> Host emitted SDP answer (`a10c43b7b52b7e8cf55db6676bb10830`) & `192.168.1.35:60960 typ host` ICE candidate -> Phone applied answer with `DTLS fpVerified=true`, rendered `ConnectionScreen` (`1920x1080`, `Codec: H.264 (MediaFoundation)`, `DTLS-SRTP + Ed25519`), and handled ICE restart offers cleanly.
5. **Memory & Background/Resume Lifecycle:** `TOTAL PSS: 131,566 KB` (idle Home) -> `187,123 KB` (active WebRTC session); background (`KEYCODE_HOME`) + foreground resume completed with `crashAfterResume: false` and zero `FATAL EXCEPTION` entries in `logcat`.

### Remaining Physical Hardware Gap

- **Live Same-Wi-Fi UDP Video & Touch Injection (`PENDING WI-FI`):** Because `wlan0` was `DOWN` on `SM-A166P`, host UDP candidate `192.168.1.35` could not exchange RTP video packets over cellular (`FPS=0` over USB WebSocket tunnel). Repeat Step 6 below once the phone joins the same Wi-Fi SSID as the Windows Host.

---

## 2. Step-by-Step Manual Physical Phone Validation Guide

Execute this checklist sequentially once a physical Android handset (`Android 7.0+ / API 24+`, recommended `Android 12–15`) is connected on the same Wi-Fi LAN as your Windows Host:

1. **Verify Checksum Before Sideloading:**
   - PowerShell on PC: `(Get-FileHash .\AnyRemote-Android-0.2.0-rc.2+4.apk -Algorithm SHA256).Hash` -> must match `b813f2e86560d1c84fd0edd76f2cb8b51f97497e95b2ea4e2ba959232d59c4c4`.
2. **Install Via USB ADB (or Local Sideload):**
   ```powershell
   adb install -r AnyRemote-Android-0.2.0-rc.2+4.apk
   adb shell dumpsys package com.anyremote.anyremote_mobile | findstr versionCode
   # Expected: versionCode=4, versionName=0.2.0-rc.2
   ```
   *(If upgrading over `0.2.0-rc.1+3`, confirm upgrade succeeds without uninstalling and preserves existing keystore identity/trust store.)*
3. **Permissions Check:**
   - Launch **AnyRemote** -> confirm Camera permission (`CAMERA`) prompts *only* when opening the QR scanner screen, while manual 6-digit pairing works if Camera permission is denied.
4. **LAN / Signaling Login & Registration:**
   - Test `LanOnly` Wi-Fi discovery (`_anyremote._tcp.local` radar icon) AND `LocalDev` `ws://<Windows-LAN-IP>:8787/ws` login/invite redemption cleanly.
5. **QR Pairing & SAS Match:**
   - Scan live QR displayed by Windows Host tray app -> confirm 6-digit SAS matches identically on both phone and PC -> approve trust on Host.
6. **Remote Desktop Video, Touch, Lifecycle & Disconnect:**
   - Confirm crisp H.264 desktop video (`Hardware MediaCodec`), tap left/right clicks, two-finger scroll, pinch zoom, soft-keyboard entry.
   - Lock screen / press Home (`30 s`) -> return -> verify reconnect or clean disconnect.
   - Disconnect normally and force Wi-Fi off -> verify Windows Host confirms `ActiveKeys=0 ActiveButtons=None`.
   - Record Manufacturer, Model, Android OS version, screen resolution, battery drain (`/proc`/`dumpsys battery`), memory (`dumpsys meminfo com.anyremote.anyremote_mobile`), and `adb logcat -d *:W`.
