# Sara (AnyRemote) — Remaining Blockers Register (`0.2.0-rc.1`)

**Target Gate:** Controlled Private Beta vs Open Public Release  
**Date:** 2026-12-07

---

| ID | Blocker | Severity for Private Beta | Severity for Open Public GA | Owner Action Required |
| --- | --- | --- | --- | --- |
| **B-01** | **Windows Authenticode Code Signing (`NotSigned`)** | **Managed Risk** (Beta testers must verify SHA-256 manually and bypass SmartScreen) | **HARD BLOCKER** | Procure commercial OV/EV Authenticode cert, sign inner `AnyRemote.TrayApp.exe` + outer setup `.exe` with RFC 3161 timestamping, regenerate SHA-256. |
| **B-02** | **Physical Android Handset Field Verification** | **HARD BLOCKER before widening beyond developer-supervised testers** | **HARD BLOCKER** | Connect physical Android hardware over ADB/Wi-Fi + cellular (`adb devices -l` = `0` locally), execute `android-device-test-report.md` Section 2 end-to-end. |
| **B-03** | **Production VPS, TLS Proxy & Live Coturn Relay** | **HARD BLOCKER before WAN beta invites** | **HARD BLOCKER** | Approve hosting budget; deploy `signaling-server/` Docker container behind `https://`/`wss://` proxy (`signal.<domain>`) + Coturn `turns:5349`/`turn:3478` (`infra/coturn/turnserver.conf`). |
| **B-04** | **Off-Host Automated Encrypted SQLite Backup Cron** | **Required Prior to Beta User Data** | **HARD BLOCKER** | Schedule encrypted `DatabaseStore.backupTo` snapshots on target VPS to off-host storage and test recovery once on live VM. |
| **B-05** | **Apple macOS/iOS Safari WebRTC Verification** | Medium (Document macOS/iOS Safari as unverified; WinCairo WebKit lacks WebRTC) | High | Execute `browser-client` WebRTC H.264 & DataChannel test on physical macOS Safari & iPadOS/iOS Safari. |
| **B-06** | **Legal Finalization & Website Endpoint Wiring** | Required before external public traffic | **HARD BLOCKER** | Finalize `docs/phase-6/privacy-policy-draft.md` & `terms-of-use-draft.md` with operator entity/contacts; wire `/beta` & `/contact` APIs & signed download URLs in Vercel. |
