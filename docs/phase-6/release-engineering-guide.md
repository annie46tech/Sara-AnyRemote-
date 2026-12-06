# Sara (AnyRemote) — Release Engineering & Signing Guide

**Target Release:** `0.2.0-beta.1` (Mobile build metadata: `0.2.0-beta.1+2`)  
**Branch:** `feature/phase-6-public-release`

---

## 1. Cross-Component Version Alignment

| Package / Manifest | Version String | Source File Verified |
| --- | --- | --- |
| Windows Host Assemblies (`Directory.Build.props`) | `0.2.0` / `0.2.0-beta.1` | `host-windows/Directory.Build.props` |
| Windows Setup Installer (`dist/`) | `0.2.0-beta.1` | `host-windows/dist/AnyRemote-Host-Setup-0.2.0-beta.1.exe` |
| Android Client (`pubspec.yaml`) | `0.2.0-beta.1+2` | `mobile-client/pubspec.yaml` |
| Browser Client (`package.json`) | `0.2.0-beta.1` | `browser-client/package.json` |
| Signaling Server (`package.json`) | `0.2.0-beta.1` | `signaling-server/package.json` |
| Official Website (`package.json` & `releases.ts`) | `0.2.0-beta.1` | `website/package.json`, `website/src/data/releases.ts` |

---

## 2. Release Artifact Verification Matrix

| Artifact | Path | Exact Byte Size | SHA-256 Digest | Signature Status |
| --- | --- | --- | --- | --- |
| **Windows Installer** | `host-windows/dist/AnyRemote-Host-Setup-0.2.0-beta.1.exe` | `56,386,933` bytes | `877ADDB9911A360DB3293E95E9963E851F646BCD53F419011C0479F9199EB936` | **`NotSigned`** (`Get-AuthenticodeSignature` returns empty signer) |
| **Android Release APK** | `mobile-client/build/app/outputs/flutter-apk/app-release.apk` | `105,270,930` bytes | `966630BE0133646C4ADCA58841156816BB7F1AE2DFBEC26121CD554A2AD027EE` | **Signed (`APK Signature Scheme v2`, external keystore)** |

> **Website Manifest Consistency:** Both SHA-256 digests and exact file sizes in `website/src/data/releases.ts` match the compiled artifacts on disk 1:1. `/downloads` preserves `Coming Soon` because neither `VITE_WINDOWS_DOWNLOAD_URL` nor `VITE_ANDROID_DOWNLOAD_URL` is configured prior to public release approval.

---

## 3. Pre-Release Signing & Publishing Steps (Pending Approval)

1. **Windows Commercial Authenticode Signing:**
   - Sign both `AnyRemote.TrayApp.exe` (inner executable before `ISCC.exe` packaging) and the outer `AnyRemote-Host-Setup-0.2.0-beta.1.exe` installer using an OV/EV code-signing certificate via `signtool.exe` with an RFC 3161 timestamp server.
   - Recompute SHA-256 after signing and update `website/src/data/releases.ts` before setting `VITE_WINDOWS_DOWNLOAD_URL`.
2. **Android Physical-Device Validation & Keystore Safety:**
   - Test `app-release.apk` (`0.2.0-beta.1+2`) on a physical Android handset over real Wi-Fi LAN + cloud signaling before setting `VITE_ANDROID_DOWNLOAD_URL`.
   - Maintain release `.jks` keystore and `key.properties` strictly offline/CI-vaulted (verified excluded by `.gitignore`).
3. **Browser Console Environment Build:**
   - Deploy `browser-client/` to Vercel (`app.<domain>`) with production `VITE_SARA_API_BASE_URL` and `VITE_SARA_SIGNALING_WS_URL`, then wire `VITE_WEB_APP_URL` on `website/`.
4. **Release Tagging Policy (Post-Approval Only):**
   - Only create signed Git tag `v0.2.0-beta.1` and publish artifacts to GitHub Releases / CDN **after** explicit user sign-off.
