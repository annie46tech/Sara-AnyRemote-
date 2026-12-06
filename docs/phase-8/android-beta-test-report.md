# Sara (AnyRemote) — Android Beta Test Report (`0.2.0-rc.1+3`)

**Audit Date:** 2026-12-07  
**Physical Android Devices Attached (`adb devices -l`):** **`0` (No physical Android phone available locally)**  
**Build Under Test:** `mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-rc.1+3.apk` (`105,270,926` bytes, SHA-256 `3e6a849b9535d70bc26a3aa118195c76a306c29132e8e612e7b92815c15d82dd`, `APK Signature Scheme v2` verified, `1` signer).

---

## 1. Classification of Checks

| Test Case | Classification | Observed Status |
| --- | --- | --- |
| `flutter analyze` | Static Analysis | **PASS (`0` issues)** |
| `flutter test` (`protocol_and_crypto_test`, `signaling_interop_test`, `touch_and_widget_test`, `widget_test`) | Unit & Simulated Widget | **PASS (`13/13` tests)** |
| Signed Release APK Integrity (`apksigner verify` + SHA-256) | Artifact Verification | **PASS (`v2` signature verified)** |
| Fresh Physical APK Install, Runtime Camera Permission, Wi-Fi mDNS Discovery | **Not tested** | Blocked (`0` physical Android phones available) |
| Physical Device QR Pairing, Live H.264 MediaCodec Decode, Touch/Keyboard Input | **Not tested** | Blocked (`0` physical Android phones available) |
| Physical Network Transitions (Same Wi-Fi / Cross Wi-Fi / 4G-5G TURN / Backgrounding) | **Not tested** | Blocked (`0` physical Android phones available + no live TURN VPS) |

> **Honesty Rule:** Prior Android Emulator verification (`Medium_Phone_API_36.1` in Phases 1–2) is **not** reported as physical-device verification. Pilot participants testing Android must record exact OEM model, Android OS version, Wi-Fi/cellular path, and `ReleaseAllInputs` background behavior per `docs/phase-7/android-device-test-report.md`.
