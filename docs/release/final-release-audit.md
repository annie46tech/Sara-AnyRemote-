# AnyRemote — Final Phase 2.5 Release Audit Report

**Audit Date:** 2026-12-07  
**Audited Scope:** Windows Host `0.2.0-beta.1`, Android Client `0.2.0-beta.1+2`, Official Website (`website/`), Security Posture, Git Repository Baseline  
**Recommendation:** **HOLD PUBLIC PRODUCTION RELEASE** until Authenticode signing, physical Android Wi-Fi validation, and CDN/backend infrastructure (Phase 3/4) are ready. **APPROVED FOR PHASE 2.5 BASELINE CHECKPOINT.**

---

## 1. Summary Matrix

| Area | Check Executed | Result | Evidence / Notes |
| --- | --- | --- | --- |
| Physical Android | `adb devices -l` | **Pending (No Device)** | Zero physical phones connected. Only emulator verification completed (`Medium_Phone_API_36.1`). |
| Android Signed APK | `flutter analyze`, `flutter test`, `apksigner verify` | **Pass** | `0` lint issues, `9/9` unit/widget tests pass, `APK Signature Scheme v2` verified (`105,270,930` B, SHA-256 `966630be...27ee`). |
| Windows Host Tests | `AnyRemote.Tests` | **Pass** | `22/22` passed, `0` skipped, DPI awareness fixed in `MonitorEnumerator.cs`. |
| Windows Installer | `ISCC.exe`, SHA-256, Shortcuts, `HKCU\Run`, Uninstall | **Pass (Unsigned)** | `AnyRemote-Host-Setup-0.2.0-beta.1.exe` (`56,386,933` B, SHA-256 `877addb9...eb936`); Start Menu, Desktop icon, `HKCU\...\Run\AnyRemote`, launch, and clean removal verified. `Authenticode`: **NotSigned**. |
| Website Build & Tests | `tsc --noEmit`, `vitest run`, `vite build` | **Pass** | `0` TS errors, `7/7` tests pass, clean `dist/` bundle. |
| Website Crawl & UI | Playwright Desktop + Mobile + Interactive checks | **Pass** | All 9 routes load cleanly, `0` console/page errors, `0` horizontal overflow, all internal links valid, tabs/modal/accordion verified. |
| Security & Deps Audit | Code review, secret scan, NuGet & `npm audit` | **Pass (0 Prod Vulns)** | Dual-layer Ed25519 + DTLS-SRTP + `ReleaseAllInputs` verified; `0` NuGet vulns; `0` prod `npm` vulns (after `react-router-dom` upgrade); `3` dev-only `vitest` advisories noted. |
| Git Baseline | `.gitignore` hardening + clean local commit | **Pass** | Excludes keys, `key.properties`, `local.properties`, builds, `dist/`, `node_modules/`. No public remote push performed. |

---

## 2. Issues Discovered & Resolved During Phase 2.5

1. **High/Moderate CVE in Production Router Dependency (`website/`):** `npm audit --omit=dev` flagged `react-router-dom@^6.29.0`. **Fixed:** Upgraded to `react-router-dom@^7.13.0`, reducing production `npm` vulnerabilities to **0**.
2. **HPKE Cipher Claim Mismatch (`website/src/pages/FeaturesPage.tsx`):** Copy stated `AES-GCM / ChaCha20`, whereas `HpkeEnvelope.cs` implements `ChaCha20-Poly1305` (`0x0003`). **Fixed:** Corrected text to `ChaCha20-Poly1305`.
3. **Inaccurate Feature Mention in Mobile Changelog (`mobile-client/CHANGELOG.md`):** Line 8 mentioned Bluetooth HID, which does not exist in `mobile-client/lib/`. **Fixed:** Removed the unimplemented mention.
4. **Uninstall Timing Sensitivity (`task-1246` -> `task-1283`):** Force-killing `AnyRemote.TrayApp.exe` immediately (<1s) before invoking `unins000.exe` left top-level runtime DLLs locked on disk. Waiting cleanly after exit (`task-1283`) yielded clean uninstallation (`RemainingDir=False`). Documented in `known-limitations.md`.
5. **Missing `.gitignore` Exclusions:** `local.properties` and `*.tsbuildinfo` were unignored. **Fixed:** Added to root `.gitignore` before baseline staging.

## 3. Release Readiness Assessment

- **Windows Host Public Binary:** Not ready for public download until signed with a trusted Authenticode certificate (website accurately displays **Coming Soon**).
- **Android Client Public Binary:** Ready for **internal/closed physical-device field testing**; public distribution awaits physical Android handset Wi-Fi verification.
- **Official Website:** Phase 2 static release candidate is verified, CSP-hardened, honest about Coming Soon / Development Mode states, and ready for static hosting once Phase 3/4 endpoints are approved.

Detailed evidence lives in:
- `docs/release/physical-device-verification.md`
- `docs/release/security-audit.md`
- `docs/release/repository-baseline.md`
- `docs/release/known-limitations.md`
