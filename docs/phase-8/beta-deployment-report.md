# Sara (AnyRemote) — Private Beta Deployment & Artifact Report

**Audit Date:** 2026-12-07  
**Branch:** `feature/phase-8-private-beta`  
**Artifact Preservation:** Both `0.2.0-beta.1` and `0.2.0-rc.1` installers/APKs remain intact; zero public downloads exposed.

---

## 1. Staging Deployment Boundary Honesty Check

- **What IS Actually Deployed Live Right Now:** `website/` portal baseline remains live at `https://sara-anyremote-site.vercel.app` (verified `9/9` routes `HTTP 200`, `Coming Soon` downloads enforced; Phase 8 `/beta` wording edits are staged locally on `feature/phase-8-private-beta` pending deployment approval).
- **What IS Prepared & Verified Locally (Stopped Before Cloud Provisioning):**
  - `signaling-server/` (`0.2.0-rc.1`, `14/14` Vitest tests, `Dockerfile` non-root runtime, `migrations/001_initial.sql` + `002_beta_invites.sql`).
  - `infra/docker-compose.yml`, `infra/caddy/Caddyfile`, `infra/coturn/turnserver.conf`, `infra/scripts/backup-sqlite.sh`, `infra/.env.example`.
  - `browser-client/` (`0.2.0-rc.1`, `8/8` Vitest tests + `vite build`, `vercel.json`).
- **What Was Intentionally NOT Done (Requires Approval & Spending Authorization):** No VPS purchased, no domain registered, no TLS certificate issued, no external Coturn server booted, and no public beta download URLs published.

---

## 2. Beta Distribution Artifacts Matrix

| Artifact | Path | Byte Size | SHA-256 Checksum | Signature / Gate Status |
| --- | --- | --- | --- | --- |
| **Windows Host RC Installer** | `host-windows/dist/AnyRemote-Host-Setup-0.2.0-rc.1.exe` | `56,414,306` | `604c1cbed59f8a4fde27ca2792ccff69e7bdbd4d7a7a39de3efbe10d5ddb331a` | **`NotSigned`** (SmartScreen warning disclosed; distribute to invited pilot testers only with checksum check) |
| **Android Client RC APK** | `mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-rc.1+3.apk` | `105,270,926` | `3e6a849b9535d70bc26a3aa118195c76a306c29132e8e612e7b92815c15d82dd` | **Signed v2** (1 signer; **physical device test pending**) |
