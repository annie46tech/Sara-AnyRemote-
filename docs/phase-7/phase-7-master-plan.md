# Sara (AnyRemote) — Phase 7 Master Plan: Release Candidate Hardening & Private Beta Readiness

**Product Identity:** Sara (official project: AnyRemote)  
**Target Release Candidate Version:** `0.2.0-rc.1` (Android build: `0.2.0-rc.1+3`)  
**Branch:** `feature/phase-7-release-candidate` (branched cleanly from `b228be2`)  
**Audit Date:** 2026-12-07  
**Authorization Scope:** Release candidate preparation & private beta readiness verification only (**no public release, no domain purchase, no VPS provisioning, no remote git push**).

---

## 1. Objectives & Execution Tracks

1. **Cross-Browser Verification Across Real Engines (`browser_compat_matrix.mjs`):**
   - Test Google Chrome, Microsoft Edge, Playwright Mozilla Firefox 159, and Playwright WebKit 27.2 against live `AnyRemote.LiveVerify.exe` + `signaling-server/`.
   - Verify authentication, dashboard, QR pairing, SAS confirmation, DTLS-SRTP WebRTC, H.264 desktop video rendering, binary mouse/keyboard inputs, clean disconnect, reconnect cycles, and browser refresh behavior.
2. **Android Physical-Device Readiness Audit:**
   - Check `adb devices -l`, audit permissions (`AndroidManifest.xml`), Gradle release signing (`build.gradle.kts`), background/pause lifecycle (`WidgetsBindingObserver`), wakelock, battery/network interruption, and screen scaling (`TouchCoordinateMapper`).
3. **Stability Hardening & Repeated Connect/Disconnect Performance Benchmarks (`perf_and_stability_e2e.mjs`):**
   - Fix reproducible lifecycle, token-refresh timing, and WebRTC capability-error UX issues.
   - Measure 5 consecutive `1080p@60` cycles + 2 `720p@30` downscaled cycles against real Windows host hardware (`WorkingSet64`, CPU time, time-to-first-frame, FPS, bitrate, RTT, disconnect latency).
4. **Security Regression Testing:**
   - Re-verify CSWSH `Origin` validation, third-party session hijack prevention, expired pairing rejection, refresh-token replay defense, malformed WireCodec packet bounds, React XSS escaping, and `ReleaseAllInputs()`.
5. **Release Candidate Packaging (`0.2.0-rc.1`) & Manifest:**
   - Bump all five components (`host-windows/`, `mobile-client/`, `browser-client/`, `signaling-server/`, `website/`) cleanly without overwriting `0.2.0-beta.1` installers/APKs; compute real SHA-256 checksums.
6. **Private Beta Deployment, User Guide & Feedback Design (`docs/phase-7/`):**
   - Author full 12-document readiness, deployment, non-technical installation, opt-in diagnostics/feedback, and blocker register.
