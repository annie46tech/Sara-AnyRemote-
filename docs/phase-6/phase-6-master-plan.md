# Sara (AnyRemote) — Phase 6 Master Plan & Release Readiness Scope

**Product Identity:** Sara (official project: AnyRemote)  
**Version Baseline:** `0.2.0-beta.1` (Android `0.2.0-beta.1+2`)  
**Branch:** `feature/phase-6-public-release`  
**Audit Date:** 2026-12-07

---

## 1. Phase 6 Objective

Prepare **Sara (AnyRemote)** for controlled public beta readiness across all five workspace components without performing unauthorized public rollout actions:

1. `host-windows/` — C# / .NET 10 / WPF Windows desktop capture, encoder, WebRTC host (`AnyRemote.Core`, `AnyRemote.Capture`, `AnyRemote.Encoder`, `AnyRemote.Input`, `AnyRemote.Network`, `AnyRemote.TrayApp`, `AnyRemote.LiveVerify`)
2. `mobile-client/` — Flutter / Dart Android remote client (`0.2.0-beta.1+2`)
3. `browser-client/` — React / TypeScript / Vite browser WebRTC console
4. `signaling-server/` — Node.js 22 / TypeScript / Fastify / `node:sqlite` signaling relay & TURN credential broker
5. `website/` — Official marketing, documentation, download manifest, and beta landing portal (`https://sara-anyremote-site.vercel.app`)

---

## 2. Workstreams Executed in Phase 6

| Workstream | Key Activities | Outcome |
| --- | --- | --- |
| **WS1 — Cross-Platform Real-Binary Integration** | Extended `AnyRemote.LiveVerify` with `--serve-cloud` mode; executed real Windows Host (`HostSessionCoordinator` + WGC + Hardware H.264 + SIPSorcery + `Win32InputInjector`) ↔ `signaling-server/` ↔ Playwright Chromium `browser-client/`. Fixed 3 real interoperability bugs uncovered during testing (`SignalingClient` JSON null omission, `PairingManager` `"WEB"` prefix mapping, browser `hpke.ts` default `"anyremote-signaling-v1"` info binding, plus `HostSessionCoordinator` immediate `session_terminate` cleanup). | **Verified using real local services & hardware capture (`1728x1080` live stream)** |
| **WS2 — Production Security Hardening** | Audited auth/JWT/CORS/CSP/DPAPI/HPKE/DTLS/TURN secrets across all 5 packages. Added WebSocket `Origin` header allowlist enforcement (`preValidation` + WS handler guard) in `signalingHub.ts` to prevent Cross-Site WebSocket Hijacking (CSWSH) while preserving native non-browser socket compatibility. Re-verified `0` production `npm` advisories across JS packages. | **Hardened & regression-tested (`12/12` signaling tests)** |
| **WS3 — Infrastructure, Backup & Recovery Verification** | Audited `infra/coturn/turnserver.conf`, `signaling-server/Dockerfile`, `.env.example`, and `migrations/001_initial.sql`. Added `DatabaseStore.backupTo()` backed by `node:sqlite` live `backup()` and validated full DB snapshot backup & restore while running in WAL mode. | **Verified via automated Vitest restore drill** |
| **WS4 — Website & Release Engineering Audit** | Re-audited live Vercel production site (`https://sara-anyremote-site.vercel.app`) across all 9 routes, security headers, mobile viewport widths (`390px`), `Web Console` links, and `Coming Soon` installer states. Verified SHA-256 checksums and code-signing posture of local `.exe` and `.apk` artifacts. | **Live site verified (`9/9` routes HTTP 200); binaries held pending signing & physical phone check** |
| **WS5 — Release Documentation Suite** | Authored 12 canonical Phase 6 readiness, architecture, legal-draft, recovery, security, checklist, and completion documents under `docs/phase-6/`. | **Completed** |

---

## 3. Non-Negotiable Release Boundaries Respected

- No commits pushed to remote git repositories.
- No domains purchased, VPS/Coturn instances provisioned, or TLS certificates ordered.
- No public release of the unsigned Windows `.exe` (`Authenticode: NotSigned`) or unverified-on-physical-handset Android `.apk`.
- No fabricated test results for Firefox, Safari/WebKit, physical Android devices, or multi-carrier WAN relays.
