# Sara (AnyRemote) — Release Candidate Build Manifest (`0.2.0-rc.1`)

**Branch:** `feature/phase-7-release-candidate`  
**Build Date:** 2026-12-07  
**Previous `0.2.0-beta.1` Artifacts Preserved:** Yes (both `AnyRemote-Host-Setup-0.2.0-beta.1.exe` and `AnyRemote-Android-0.2.0-beta.1+2.apk` retained untouched alongside RC builds).

---

## 1. Release Candidate Artifact & Build Matrix

| Component Name | RC Version | Build Date | Artifact / Output Path | Exact Byte Size | SHA-256 Checksum | Signature Status | Latest Test Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Windows Host Setup (`host-windows`)** | `0.2.0-rc.1` | 2026-12-07 | `host-windows/dist/AnyRemote-Host-Setup-0.2.0-rc.1.exe` | `56,414,306` bytes (`53.8 MB`) | `604c1cbed59f8a4fde27ca2792ccff69e7bdbd4d7a7a39de3efbe10d5ddb331a` | **`NotSigned`** (Commercial OV/EV Authenticode cert pending) | `25/25` `AnyRemote.Tests` pass + Live Chrome/Edge/Firefox E2E pass |
| **Android Mobile APK (`mobile-client`)** | `0.2.0-rc.1+3` | 2026-12-07 | `mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-rc.1+3.apk` | `105,270,926` bytes (`100.4 MB`) | `3e6a849b9535d70bc26a3aa118195c76a306c29132e8e612e7b92815c15d82dd` | **Signed (`APK Signature Scheme v2`, 1 signer)** | `flutter analyze` `0` issues; `13/13` unit tests pass (**physical phone field test pending**) |
| **Browser Console Bundle (`browser-client`)** | `0.2.0-rc.1` | 2026-12-07 | `browser-client/dist/` (Vite production bundle) | Static SPA bundle | Reproducible Vite output | Served over HTTPS (Vercel config ready) | `7/7` Vitest tests + Chrome/Edge/Firefox real-host E2E pass (WinCairo WebKit lacks WebRTC) |
| **Signaling Server Build (`signaling-server`)** | `0.2.0-rc.1` | 2026-12-07 | `signaling-server/dist/` (Node 22 compiled output) | Containerizable JS bundle | Built via `tsc -p tsconfig.json` | Docker `node:22-alpine` non-root (`Dockerfile`) | `13/13` Vitest tests pass (`0` prod `npm` vulns) |
| **Official Website (`website`)** | `0.2.0-rc.1` | 2026-12-07 | `website/dist/` (Vite production bundle) | Static SPA bundle | Reproducible Vite output | Vercel Edge HTTPS + strict CSP/HSTS (`website/vercel.json`) | `7/7` Vitest tests pass; live `9/9` routes `HTTP 200` (`Coming Soon` enforced) |

---

## 2. Preserved Baseline Artifacts (`0.2.0-beta.1`)

| Artifact | Byte Size | SHA-256 Digest |
| --- | --- | --- |
| `host-windows/dist/AnyRemote-Host-Setup-0.2.0-beta.1.exe` | `56,386,933` bytes | `877addb9911a360db3293e95e9963e851f646bcd53f419011c0479f9199eb936` |
| `mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-beta.1+2.apk` | `105,270,930` bytes | `966630be0133646c4adca58841156816bb7f1ae2dfbec26121cd554a2ad027ee` |

> **Publication Guard:** Neither `AnyRemote-Host-Setup-0.2.0-rc.1.exe` nor `AnyRemote-Android-0.2.0-rc.1+3.apk` has been uploaded or linked publicly (`VITE_WINDOWS_DOWNLOAD_URL` and `VITE_ANDROID_DOWNLOAD_URL` remain unset on Vercel).
