# Sara (AnyRemote) — Phase 7 Completion Report: Release Candidate Hardening & Private Beta Readiness

**Product Identity:** Sara (official project: AnyRemote)  
**Release Candidate Version:** `0.2.0-rc.1` (Android build: `0.2.0-rc.1+3`)  
**Branch:** `feature/phase-7-release-candidate`  
**Audit Date:** 2026-12-07  
**Private Beta Recommendation:** **READY FOR INVITE-ONLY DEVELOPER / SUPERVISED PRIVATE BETA ON DESKTOP BROWSERS (CHROME, EDGE, FIREFOX) + WINDOWS HOST; HOLD PUBLIC OR BROAD MOBILE BETA** until commercial Authenticode signing, physical Android Wi-Fi/cellular verification, and approved cloud VPS + Coturn deployment are executed.

---

## 1. Defects & Stability Improvements Fixed in Phase 7

1. **Proactive Browser JWT Refresh Before Expiry (`browser-client/src/context/AuthContext.tsx`):** Shifted timer scheduling from exact `expiresAtMs` (which raced with API calls right at expiry) to `30s` before expiration (`80%` TTL for short test tokens).
2. **Instant Host Session Cleanup on Browser Refresh / Unmount (`browser-client/src/pages/RemoteSessionPage.tsx`):** Added `pagehide` handler calling `disconnect(true)` plus StrictMode mount-cancellation protection so refreshing or closing an active tab immediately dispatches WebSocket `session_terminate` and releases host inputs.
3. **Graceful Missing-WebRTC Error Message (`browser-client/src/rtc/remoteSessionManager.ts`):** Added explicit `typeof RTCPeerConnection === 'undefined'` guard returning an actionable supported-browser notice rather than a raw ReferenceError (`Can't find variable: RTCPeerConnection`).
4. **Release Packaging Manifest Preservation (`host-windows/installer/Build-Release.ps1`):** Parameterized output manifest naming to `windows-release-manifest-$Version.json` so `0.2.0-rc.1` packaging preserves `0.2.0-beta.1` installers and manifests untouched.
5. **User Documentation Overhaul (`website/src/pages/DocsPage.tsx` + `docs/phase-7/user-installation-guide.md`):** Updated `/docs` with plain-language guides for installation, Chrome/Edge/Firefox Web Console usage, SAS verification, safe disconnection, checksum verification, and honest beta limits.

---

## 2. Final Verification Summary Across All Five Components

| Component | Version | Checks Executed After Final Edits | Outcome |
| --- | --- | --- | --- |
| **`host-windows/`** | `0.2.0-rc.1` | `dotnet test AnyRemote.Tests.csproj` (`25/25`), `Build-Release.ps1 -Version "0.2.0-rc.1"` (`ISCC.exe`), live `real_windows_browser_e2e.mjs`, `browser_compat_matrix.mjs`, `perf_and_stability_e2e.mjs` | **PASS** (Windows installer compiled cleanly: `56,414,306 B`, SHA-256 `604c1cbe...d5ddb331a`, **`NotSigned`**) |
| **`mobile-client/`** | `0.2.0-rc.1+3` | `flutter analyze` (`0` issues), `flutter test` (`13/13`), `flutter build apk --release`, `apksigner verify` (v2 signed) | **PASS (Static/Unit/APK Build)** — **Physical Android verification pending (`adb devices -l` empty)** |
| **`browser-client/`** | `0.2.0-rc.1` | `tsc --noEmit`, `vitest run` (`7/7`), `vite build`, `browser_e2e.mjs`, `real_windows_browser_e2e.mjs`, `browser_compat_matrix.mjs` (`Chrome`, `Edge`, `Firefox` pass; WinCairo `WebKit` fails cleanly at missing `RTCPeerConnection`) | **PASS** |
| **`signaling-server/`** | `0.2.0-rc.1` | `tsc --noEmit`, `vitest run` (`13/13` including 3rd-party hijack, replay, expired pairing, malformed JSON, CSWSH Origin, WAL backup/restore), `tsc -p tsconfig.json` | **PASS** |
| **`website/`** | `0.2.0-rc.1` | `tsc --noEmit`, `vitest run` (`7/7`), `vite build` (`Coming Soon` states intact) | **PASS** |

---

## 3. Deliverable Documentation Index (`docs/phase-7/`)

1. `phase-7-master-plan.md`
2. `release-candidate-test-plan.md`
3. `android-device-test-report.md`
4. `browser-compatibility-report.md`
5. `performance-benchmark-report.md`
6. `security-regression-report.md`
7. `release-candidate-manifest.md`
8. `private-beta-deployment-guide.md`
9. `user-installation-guide.md`
10. `beta-feedback-process.md`
11. `remaining-blockers.md`
12. `phase-7-completion-report.md`
