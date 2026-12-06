# Sara (AnyRemote) — Public Release Gate Checklist (`0.2.0-beta.1`)

**Rule:** Do **NOT** trigger public artifact downloads, live VPS cutover, or GitHub release tags until **all blockers** below transition from `[ ]` to `[x]` and explicit owner approval is granted.

---

## 1. Pre-Release Technical & Security Gates (Verified in Phase 6)

- [x] **Branch Isolation:** Phase 6 changes isolated on `feature/phase-6-public-release`; no remote push executed.
- [x] **Windows Host Test Suite (`AnyRemote.Tests`):** `25/25` unit, crypto, HPKE RFC 9180, WireCodec, WebRTC loopback, and capture/encoder tests pass.
- [x] **Signaling Server Suite (`signaling-server/`):** `12/12` Vitest tests pass (`typecheck`, `vitest run`, `build`), including CSWSH disallowed-`Origin` rejection (`HTTP 403`) and live WAL `backupTo` restore drill.
- [x] **Browser Client Suite (`browser-client/`):** `6/6` Vitest tests pass (`typecheck`, `vitest run`, `tsc -b && vite build`), plus `real_windows_browser_e2e.mjs` (`AnyRemote.LiveVerify` ↔ `signaling-server` ↔ Chromium `1728x1080` live video + binary input + blur `ReleaseAllInputs` + clean `Disconnect`).
- [x] **Android Client Static & Unit Checks (`mobile-client/`):** `flutter analyze` (`0` issues) and `flutter test` (`13/13` pass); release APK signed (`APK Signature Scheme v2`, SHA-256 verified).
- [x] **Official Website (`website/` & Vercel Live):** `7/7` Vitest tests pass; live `https://sara-anyremote-site.vercel.app` passes all `9/9` routes (`HTTP 200`), HSTS/CSP headers, `0` console errors, `0 px` mobile overflow, accurate `Coming Soon` states.
- [x] **Production Dependency Audit (`npm audit --omit=dev`):** `0` production vulnerabilities across `website/`, `browser-client/`, and `signaling-server/`.
- [x] **Secret & Key Hygiene:** `.gitignore` verified; zero keystores, `.pfx`, `.env`, `.sqlite`, or TURN shared secrets committed.
- [x] **Legal Drafts Ready for Review:** `privacy-policy-draft.md` and `terms-of-use-draft.md` authored.

---

## 2. Mandatory Remaining Launch Blockers (Held Pending Approval & Provisioning)

- [ ] **Windows Authenticode Code Signing:** Obtain commercial OV/EV code-signing certificate; sign `AnyRemote.TrayApp.exe` and `AnyRemote-Host-Setup-0.2.0-beta.1.exe`; update `website/src/data/releases.ts` SHA-256 + `signingState`.
- [ ] **Physical Android Device Field Test:** Install signed `app-release.apk` (`0.2.0-beta.1+2`) on a physical Android phone; verify LAN Wi-Fi discovery, QR pairing, desktop video playback, touch/keyboard input, `ReleaseAllInputs`, and battery/thermal telemetry.
- [ ] **Production VPS, TLS & Coturn Provisioning:** Deploy `signaling-server/` Docker container behind `https://` / `wss://` reverse proxy (`signal.<domain>`), configure `infra/coturn/turnserver.conf` with TLS certs on `5349`/`3478`, and verify cellular/symmetric NAT traversal.
- [ ] **Off-Host Automated Backup Cron:** Configure automated encrypted periodic SQLite `backupTo` exports to off-host object storage and run one post-deploy restore drill on the production VPS.
- [ ] **Cross-Browser Smoke Tests:** Verify `browser-client` WebRTC H.264 & DataChannels cleanly in Firefox and Safari/WebKit in addition to Chromium.
- [ ] **Legal Finalization & Operator Contact Wiring:** Review `privacy-policy-draft.md` & `terms-of-use-draft.md` with legal counsel, insert operator legal entity/support email, and wire `/beta` & `/contact` website submission endpoints.
- [ ] **Vercel Production Env Cutover (`VITE_WEB_APP_URL`, Download URLs):** Set `VITE_WINDOWS_DOWNLOAD_URL`, `VITE_ANDROID_DOWNLOAD_URL`, and `VITE_WEB_APP_URL` only after artifacts are signed, field-verified, and hosted.
