# Sara (AnyRemote) — Reliability, Failover & Recovery Verification Report

**Phase:** 9 — External Pilot Enablement & Production Infrastructure  
**Verification Scope:** Real Windows Host (`AnyRemote.LiveVerify.exe --serve-cloud`) + `signaling-server` (SQLite WAL) + Playwright Chromium (`158.0.0.0`) + Edge + Firefox 159  
**Automated Harness Added:** [browser-client/e2e/reliability_drill.mjs](file:///G:/Anydesk/browser-client/e2e/reliability_drill.mjs) & [signaling-server/test/signaling.test.ts](file:///G:/Anydesk/signaling-server/test/signaling.test.ts)

---

## 1. Executed Reliability & Failure Recovery Matrix

| Scenario | Test Mechanism | Verified Behavior & Evidence | Result |
| :--- | :--- | :--- | :--- |
| **Signaling Server Restart + Host Auto-Reconnect** | [reliability_drill.mjs](file:///G:/Anydesk/browser-client/e2e/reliability_drill.mjs) + [signaling.test.ts](file:///G:/Anydesk/signaling-server/test/signaling.test.ts) | Closed `signaling-server`, restarted cleanly on the same `boundPort` & SQLite DB. Windows Host `SignalingClient.cs` automatically reconnected, re-authenticated (`auth_response` -> `auth_ok`), and restored online status in `hub.isDeviceOnline(hostId)` without host restart. Users, trust links, and replay nonces survived across restart. | **PASS** |
| **SQLite Live Hot Backup & Restore** | [signaling.test.ts](file:///G:/Anydesk/signaling-server/test/signaling.test.ts) + [backup-sqlite.sh](file:///G:/Anydesk/infra/scripts/backup-sqlite.sh) + [restore-sqlite.sh](file:///G:/Anydesk/infra/scripts/restore-sqlite.sh) | Verified `DatabaseStore.backupTo` creates consistent hot WAL snapshots returning `PRAGMA integrity_check == ok` and restores users, devices, and trust links without data loss. Added production quarantine-before-restore shell template. | **PASS** (Unit test + template review) |
| **Expired JWT Access Token Rejection** | [signaling.test.ts](file:///G:/Anydesk/signaling-server/test/signaling.test.ts) (`signJwt(..., -10)`) | Requests to `/api/v1/auth/me` and `/api/v1/auth/export` with expired JWT returned **`401 Unauthorized`**. | **PASS** |
| **Refresh Token Rotation & Replay Detection** | [signaling.test.ts](file:///G:/Anydesk/signaling-server/test/signaling.test.ts) | `/api/v1/auth/refresh` rotates opaque 32-byte tokens (`user_sessions`); replaying the consumed token returns **`401 INVALID_REFRESH`** and revokes active family sessions. | **PASS** |
| **Ephemeral TURN Credential TTL Expiry** | [signaling.test.ts](file:///G:/Anydesk/signaling-server/test/signaling.test.ts) (`IceConfigProvider`) | Verified `username` timestamp = `issuedAt + 60`, valid HMAC-SHA1 credential matching shared secret, and deterministic expiry once `t > expiryUnix`. *(Live remote Coturn relay remains untested pending approved VPS.)* | **PASS (Logic / Unit)** |
| **Browser Page Refresh During Active Stream (`ReleaseAllInputs`)** | [reliability_drill.mjs](file:///G:/Anydesk/browser-client/e2e/reliability_drill.mjs) | Held `KeyA` over `1728x1080` WebRTC stream -> invoked `page.reload()`. `pagehide` triggered clean WS `session_terminate`; Host logged `[HOST_SESSION] Ended` and `ReleaseAllInputs()` (`ActiveKeys=0 ActiveButtons=None`). | **PASS** |
| **Post-Refresh Login & Consecutive Session Recovery** | [reliability_drill.mjs](file:///G:/Anydesk/browser-client/e2e/reliability_drill.mjs) + [browser_compat_matrix.mjs](file:///G:/Anydesk/browser-client/e2e/browser_compat_matrix.mjs) | Re-authenticated after reload (confirming zero `localStorage`/`sessionStorage` token leaks & persistent `IndexedDB` key), started Session #2, rendered `1728x1080` stream cleanly (`0` console errors). | **PASS** |
| **Mid-Session Device Revocation & Account Deletion Cutoff** | [reliability_drill.mjs](file:///G:/Anydesk/browser-client/e2e/reliability_drill.mjs) + [signaling.test.ts](file:///G:/Anydesk/signaling-server/test/signaling.test.ts) | Calling `POST /api/v1/devices/:deviceId/revoke` mid-stream or `DELETE /api/v1/auth/account` immediately closes live WebSockets with close code **`4003`**, terminates active sessions in SQLite, rejects re-registration (`403`), and rejects subsequent logins (`401`). | **PASS** |
| **Concurrent Multi-Session Isolation** | [signaling.test.ts](file:///G:/Anydesk/signaling-server/test/signaling.test.ts) | Verified concurrent sessions between independent pairs (`PC1↔MOB1` and `PC2↔MOB2`) with cross-pair ICE injection blocked via `UNAUTHORIZED_SESSION`. | **PASS** |
| **Browser Window Blur Sticky-Key Safety** | [real_windows_browser_e2e.mjs](file:///G:/Anydesk/browser-client/e2e/real_windows_browser_e2e.mjs) + [AnyRemote.Tests](file:///G:/Anydesk/host-windows/src/AnyRemote.Tests/InputInjectorTests.cs) | `blur` during held `KeyA` invokes `ReleaseAllInputs()` on Windows Host (`ActiveKeys=0 ActiveButtons=None`), plus 25/25 C# unit tests pass. | **PASS** |

---

## 2. Fresh Full-Suite Regression Numbers Observed in Phase 9

| Suite | Command | Passed / Status |
| :--- | :--- | :--- |
| **Windows Host (`.NET 10`)** | `dotnet test src\AnyRemote.Tests\AnyRemote.Tests.csproj --no-restore` | **25 / 25 Passed** (`0` failed, `0` skipped) |
| **Android Client (`Flutter`)** | `flutter analyze; flutter test` | `flutter analyze`: **0 issues**; `flutter test`: **13 / 13 Passed** |
| **Signaling Server (`Node 22`)** | `npm run typecheck; npm test; npm run build` | **16 / 16 Passed** + TypeScript build clean + `0` prod vulnerabilities |
| **Browser Client Unit & Build** | `npm run typecheck; npm test; npm run build` | **8 / 8 Passed** + Vite production build clean + `0` prod vulnerabilities |
| **Playwright Core & Real Host E2E** | `node e2e/browser_e2e.mjs` + `node e2e/real_windows_browser_e2e.mjs` | **PASS** (`1728x1080` at `59 FPS`, `1 ms` latency, `2530 kbps`, `0` console/page errors) |
| **Playwright Compatibility Matrix** | `node e2e/browser_compat_matrix.mjs` | **Chrome / Edge / Firefox 159: PASS** (`1728x1080`); WebKit 27.2 WinCairo shows expected WebRTC-missing guard |
| **Playwright Phase 9 Reliability Drill** | `node e2e/reliability_drill.mjs` | **PASS** (`all 8 recovery & revocation checks true`, `0` errors) |
| **Website Tests, Audit & Live Check** | `npm run typecheck; npm test; npm run build` + `Invoke-WebRequest` | **7 / 7 Passed** + `0` prod vulnerabilities + Vercel live **`HTTP 200`** |
