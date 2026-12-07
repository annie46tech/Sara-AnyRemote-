# Sara (AnyRemote) — Android APK Distribution & Keystore Security Guide

**Phase:** 13 — Hardware Validation, Free Distribution & Release Readiness  
**Artifact:** [AnyRemote-Android-0.2.0-rc.2+4.apk](file:///G:/Anydesk/mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-rc.2+4.apk) (`105,270,926` bytes)  
**SHA-256 Digest:** `b813f2e86560d1c84fd0edd76f2cb8b51f97497e95b2ea4e2ba959232d59c4c4`  
**Signature Status:** **Verified (`apksigner verify`: Scheme v2 = `true`, Signers = `1`)**

---

## 1. Audited Android Packaging Configuration

Verified directly inside [build.gradle.kts](file:///G:/Anydesk/mobile-client/android/app/build.gradle.kts) & [AndroidManifest.xml](file:///G:/Anydesk/mobile-client/android/app/src/main/AndroidManifest.xml):

| Setting | Value / Behavior Verified | Notes |
| :--- | :--- | :--- |
| **Package Identifier (`applicationId` / `namespace`)** | **`com.anyremote.anyremote_mobile`** | Locked cleanly; changing ID later breaks in-place upgrades and requires explicit migration guide. |
| **SDK Compatibility** | `minSdk = 24` (`Android 7.0+`), `targetSdk = flutter.targetSdkVersion` | Broad compatibility while enforcing scoped storage & runtime permissions. |
| **Version Progression** | `0.2.0-beta.1+2` (`versionCode=2`) -> `0.2.0-rc.1+3` (`3`) -> `0.2.0-rc.2+4` (`4`) | Strictly monotonic `versionCode` using identical release signing key so upgrades succeed seamlessly. |
| **Fail-Closed Release Signing** | Throws `GradleException` if `android/key.properties` or `ANYREMOTE_KEYSTORE_*` is missing | Zero silent debug-key signing on release APKs. |
| **Credential Isolation (`.gitignore`)** | Excludes `key.properties`, `*.jks`, `*.keystore`, `*.pfx`, `*.p12`, `*.apk` | Verified `SecretGrepHits=0` in Git; keystore credentials never printed or committed. |
| **Permissions & Network Security** | `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `CHANGE_WIFI_MULTICAST_STATE`, optional `CAMERA`, `WAKE_LOCK`; `usesCleartextTraffic="true"` for RFC 1918 LAN discovery (`wss://` enforced in `cloudStaging`/`production`) | Minimal necessary permission set; no SMS, contacts, location, or Accessibility misuse. |

---

## 2. Signing-Key Backup & Recovery Procedure

1. Store the encrypted `.jks` keystore + encrypted backup copy of `key.properties` in **two independent offline locations** (e.g., encrypted hardware USB + encrypted password-manager vault — **never inside Git, cloud public buckets, or unencrypted zip archives**).
2. Verify APK integrity before sideloading on any phone:
   ```powershell
   Get-FileHash .\AnyRemote-Android-0.2.0-rc.2+4.apk -Algorithm SHA256
   apksigner.bat verify --verbose .\AnyRemote-Android-0.2.0-rc.2+4.apk
   ```
3. **Warning on Sideloading:** Outside Google Play, Android prompts *Install unknown apps* once per browser/file-manager source; instruct testers to verify SHA-256 before enabling the temporary source toggle and turning it back off afterward.
