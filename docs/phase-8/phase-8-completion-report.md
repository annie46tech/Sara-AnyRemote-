# Sara (AnyRemote) — Phase 8 Completion Report: Controlled Private Beta Pilot

**Product Identity:** Sara (official project: AnyRemote)  
**Release Candidate Baseline:** `0.2.0-rc.1` (Android build: `0.2.0-rc.1+3`)  
**Branch:** `feature/phase-8-private-beta`  
**Audit Date:** 2026-12-07  
**Final Verdict:** **Ready for local pilot only** (controlled Windows Host ↔ Browser Console / LAN local pilot with explicitly invited testers). Broad external WAN & Android private beta opening requires approved cloud VPS/Coturn provisioning, physical Android handset validation, and commercial Windows Authenticode signing.

---

## 1. Phase 8 Summary of Implemented Changes

1. **Private Beta Invite-Only Access Control (`signaling-server/` & `browser-client/`):**
   - Added `002_beta_invites.sql`, defaulted `SARA_REGISTRATION_MODE=invite_only`, enforced SHA-256-hashed single-use/expiring/revocable/email-bound invites on `POST /api/v1/auth/register`, added operator invite management endpoints (`src/routes/invites.ts`), and integrated the `Beta Invite Code` field (`#reg-invite`) in `LoginPage.tsx`.
2. **Staging Infrastructure & Telemetry (`infra/`, `signaling-server/`):**
   - Added TLS/WSS proxy template (`infra/caddy/Caddyfile`), automated WAL online backup script (`infra/scripts/backup-sqlite.sh`), `SARA_REGISTRATION_MODE=invite_only` in Compose/env templates, and non-PII operator health/metrics (`database: 'ok'`, `totalUsers`, `registeredDevices`, `inviteRejectionsTotal`, `pairingFailuresTotal`, `webrtcFailuresTotal`, `processMemoryRssMb`, `processCpuUserMs`).
3. **Windows Host Multi-Session Memory Fix (`host-windows/`):**
   - Fixed Vortice `ImmediateContext` RCW wrapper retention in `D3D11VideoConverter.cs` and added teardown Gen2 optimized GC in `RemoteDesktopSession.cs`, dropping 5-cycle post-disconnect `WorkingSet64` from **`217.31 MB` -> `145.34 MB`** (`-33.1%`, bounded plateau instead of monotonic climb).
4. **Beta Website Alignment (`website/`):** Updated `/beta` page copy cleanly to reflect closed invite-only pilot status with downloads held `Coming Soon`.

---

## 2. Verification Summary Across All Components

| Suite | Result | Classification |
| --- | --- | --- |
| `host-windows/` (`AnyRemote.Tests` + `LiveVerify`) | **`25/25` Pass** (`0` warnings) | Real hardware capture/encode + local loopback |
| `signaling-server/` (`tsc`, `vitest run`, `tsc build`) | **`14/14` Pass** | Real local Fastify + WAL `node:sqlite` |
| `browser-client/` (`tsc`, `vitest run`, `vite build`) | **`8/8` Pass** | Unit + jsdom |
| `browser-client/` Multi-Browser E2E (`browser_compat_matrix.mjs`) | **Chrome / Edge / Firefox 159 Pass (`1728x1080`)**; WinCairo WebKit fails cleanly (`RTCPeerConnection` missing) | Real Windows Host + invite-only `signaling-server` + Real Browsers |
| `browser-client/` Perf & 5-Cycle Stress (`perf_and_stability_e2e.mjs`) | **`1080p@60` (`412–529 ms` reconnect, `57–60 FPS`, `145.34 MB` final) & `720p@30` (`522 ms`, `27–29 FPS`, `126.08 MB`) Pass** | Real Windows Host + Chromium |
| `browser-client/` Simulated & Real-Host E2E (`browser_e2e.mjs`, `real_windows_browser_e2e.mjs`) | **Both Pass** (`invite_only` active, `ActiveKeys=0 ActiveButtons=None`, `0` console/page errors) | Simulated & Real Windows Host |
| `mobile-client/` (`flutter analyze`, `flutter test`) | **`0` issues, `13/13` Pass**; **Physical device Not tested** (`adb devices -l` empty) | Static & unit only |
| `website/` (`tsc`, `vitest run`, `vite build`) | **`7/7` Pass** | Unit + SPA build |

---

## 3. Documentation Deliverables (`docs/phase-8/`)

All 14 required Phase 8 documents (`phase-8-master-plan.md` through `phase-8-completion-report.md`) reside cleanly in `docs/phase-8/`.
