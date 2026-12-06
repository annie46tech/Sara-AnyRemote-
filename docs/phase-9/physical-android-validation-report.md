# Sara (AnyRemote) — Physical Android Device Validation & Field Readiness Report

**Phase:** 9 — External Pilot Enablement & Production Infrastructure  
**Target Artifact:** `mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-rc.1+3.apk` (`105,270,926` bytes)  
**SHA-256 Digest:** `3e6a849b9535d70bc26a3aa118195c76a306c29132e8e612e7b92815c15d82dd`  
**APK Signature Verification (`apksigner verify`):** **Verified (`APK Signature Scheme v2 = true`)**  
**Physical Hardware Verification Status:** **Not Tested (`0` physical Android handsets connected via ADB during Phase 9)**

---

## 1. ADB & Local Hardware Detection Check

Executed directly on the Windows development workstation during Phase 9:

```text
> $env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe devices -l
* daemon started successfully
List of devices attached
```

Result: **No physical Android phone or tablet is attached locally.** Because Android OEM behavior (background socket freezing, Doze mode, Mali/Adreno MediaCodec H.264 decoder quirks, hardware keyboard mapping, and camera QR viewfinder focus) differs substantially from an x86_64 emulator, **Phase 9 strictly preserves the distinction that emulator verification does NOT count as physical-device sign-off.**

---

## 2. Verified Non-Hardware Preconditions (`PASS`)

| Verification Check | Tool / Method | Phase 9 Result |
| :--- | :--- | :--- |
| **Dart Static Analysis** | `flutter analyze` | **PASS** — `No issues found! (13.5s)` |
| **Flutter Automated Suite** | `flutter test` (`protocol_and_crypto_test.dart`, `signaling_interop_test.dart`, `touch_and_widget_test.dart`, `widget_test.dart`) | **PASS** — **`13/13` tests passed** (includes wire-codec parity with C#, RFC 9180 HPKE DHKEM test vector, Ed25519 QR signature verify, WS auth challenge/response, TouchCoordinateMapper letterbox/pinch zoom math, WindowsKeyMap shortcuts) |
| **Release APK Artifact Integrity** | `Get-FileHash -Algorithm SHA256` | **PASS** — Matches `3e6a849b9535d70bc26a3aa118195c76a306c29132e8e612e7b92815c15d82dd` (`105,270,926` bytes) |
| **APK Release Signing Verification** | `apksigner verify --verbose --print-certs` | **PASS** — Scheme v2 valid, 1 signer (`CN=AnyRemote Mobile, OU=Engineering, O=AnyRemote, L=Bengaluru, ST=KA, C=IN`, cert SHA-256 `c531fa033eb77dd214c14261a0cec97e677bdb5e21192fa3c8b99d0a835fdc90`) |

> **Keystore Security Note:** `mobile-client/android/key.properties` and the release `.jks` keystore remain excluded from Git via `.gitignore` and were not printed or exposed in Phase 9 logs.

---

## 3. Physical Android Test Protocol (Required Prior to Broad Mobile Pilot)

Execute every checklist step below on **at least two physical Android devices** (recommended: 1 mid-range ARM64 Snapdragon/MediaTek phone on Android 12–15 + 1 Android tablet or secondary OEM like Samsung/Pixel/Xiaomi/OnePlus):

1. **Clean Sideload Install:**
   ```powershell
   adb install -r AnyRemote-Android-0.2.0-rc.1+3.apk
   adb shell dumpsys package com.anyremote.mobile | findstr versionName
   ```
   Confirm `0.2.0-rc.1` installs cleanly without Play Protect tampering errors (user-confirmed sideload warning is expected outside Play Store).
2. **Permissions & Keystore Persistence:**
   - Launch Sara -> verify Camera permission prompt only triggers on QR Scanner screen.
   - Verify Ed25519 / X25519 identity persists across force-stop + cold relaunch.
3. **Pairing (Camera QR + Manual 6-Digit SAS):**
   - Scan live QR displayed by Windows Host tray app -> confirm SAS 6-digit match -> approve on Windows Host.
   - Retry manual 6-digit pairing code flow.
4. **LAN & WAN / Cellular Remote Control Session:**
   - **LAN Wi-Fi:** Confirm `1080p` H.264 hardware decode smooth playback (`zero green frames / zero stride skew`).
   - **Cellular `4G/5G` over Cloud WSS + Coturn:** Connect via HTTPS/WSS endpoint -> verify audio-less desktop video + remote touch tap, double-tap, two-finger scroll, pinch-to-zoom, and soft keyboard text entry.
5. **Lifecycle, Backgrounding & OEM Battery Saver Recovery:**
   - Press Android Home / lock screen for `30 s` while connected -> resume app -> confirm clean reconnect or deterministic teardown with **zero stuck Win32 modifier keys** on Windows Host (`ActiveKeys=0 ActiveButtons=None`).
6. **Screenshot & `adb logcat` Evidence Capture:**
   - Capture `adb logcat -d *:W` during session + screen screenshots and log frame drop/battery behavior across OEMs.

---

## 4. External Pilot Decision Impact

- **Windows Host + Browser Console external pilot:** Can proceed once VPS + Coturn (`WAN-01`..`WAN-03`) are verified.
- **Physical Android distribution:** Must remain **explicitly gated (`developer-only sideload / internal physical verification first`)** until at least one physical handset executes Steps 1–6 above cleanly.
