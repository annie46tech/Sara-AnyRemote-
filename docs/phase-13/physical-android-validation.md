# Sara (AnyRemote) — Phase 13 Physical Android Validation Report (`0.2.0-rc.2+4`)

**Phase:** 13 — Hardware Validation, Free Distribution & Release Readiness  
**Artifact Tested Locally:** [AnyRemote-Android-0.2.0-rc.2+4.apk](file:///G:/Anydesk/mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-rc.2+4.apk) (`105,270,926` bytes, SHA-256 `b813f2e86560d1c84fd0edd76f2cb8b51f97497e95b2ea4e2ba959232d59c4c4`)  
**Physical Android Hardware Status:** **PENDING PHYSICAL DEVICE (`adb devices -l` returned `0` attached phones)**

---

## 1. Phase 13 Hardware Detection Check

```text
> $env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe devices -l
* daemon not running; starting now at tcp:5037
* daemon started successfully
List of devices attached
```

Because **no physical Android smartphone or tablet** is attached, **zero physical-device tests were run** during Phase 13. Non-hardware `flutter analyze` (`0` issues), `flutter test` (`14/14` passed), and `apksigner verify` (Scheme v2 = `true`) remain verified; emulator runs are intentionally excluded from physical sign-off.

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
