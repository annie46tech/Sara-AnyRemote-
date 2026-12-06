# AnyRemote — Physical Android Device Verification Report

**Audit Date:** 2026-12-07  
**Target Artifact:** `mobile-client/build/app/outputs/flutter-apk/app-release.apk` (`0.2.0-beta.1+2`)  
**SHA-256:** `966630be0133646c4adca58841156816bb7f1ae2dfbec26121cd554a2ad027ee`

## 1. Physical Device Detection

Command executed:

```powershell
adb devices -l
```

Observed output:

```text
List of devices attached
```

**Status:** **NO PHYSICAL ANDROID DEVICE CONNECTED — PHYSICAL VERIFICATION PENDING**

Per strict verification policy, emulator checks are never substituted for physical-phone Wi-Fi telemetry or physical touch testing.

## 2. Signing & Emulator Baseline Verified

While physical-device verification remains pending, the rebuilt `0.2.0-beta.1+2` release APK passed:

1. **Signature verification (`apksigner.bat verify --verbose --print-certs`):**
   - `APK Signature Scheme v2`: `true`
   - Signer DN: `CN=AnyRemote Mobile, OU=Engineering, O=AnyRemote, L=Bengaluru, ST=KA, C=IN`
   - Certificate SHA-256: `c531fa033eb77dd214c14261a0cec97e677bdb5e21192fa3c8b99d0a835fdc90`
   - RSA Key Size: `2048` bits
2. **Static analysis & unit/widget suite:**
   - `flutter analyze`: 0 issues found
   - `flutter test`: 9/9 passed
3. **Clean emulator install & launch (`Medium_Phone_API_36.1`):**
   - Clean install succeeded (`Success`)
   - Verified `versionCode=2`, `versionName=0.2.0-beta.1`, `minSdk=24`, `targetSdk=36`
   - Launched cleanly to `com.anyremote.anyremote_mobile/.MainActivity`

## 3. Remaining Physical-Device Checklist (Before Public APK Distribution)

- [ ] Connect a physical Android device over USB debugging (`adb devices -l`) on the same LAN Wi-Fi as the Windows Host.
- [ ] Install signed `app-release.apk` (`adb install -r`).
- [ ] Verify camera permission prompt & QR code scanning, plus Wi-Fi mDNS `_anyremote._tcp.local` host discovery.
- [ ] Measure physical device resolution, decoder FPS, bitrate, RTT latency, packet loss, and touch/scroll/keyboard/fullscreen accuracy against Windows Host `0.2.0-beta.1`.
- [ ] Verify disconnect/reconnect `ReleaseAllInputs` failsafe over real Wi-Fi.
