# Sara (AnyRemote) — Phase 8 Master Plan: Controlled Private Beta Deployment & Pilot Testing

**Product Identity:** Sara (official project: AnyRemote)  
**Release Candidate Baseline:** `0.2.0-rc.1` (Android build: `0.2.0-rc.1+3`)  
**Branch:** `feature/phase-8-private-beta`  
**Audit Date:** 2026-12-07  
**Scope Gate:** Controlled invite-only pilot preparation & validation only (**no public launch, no public downloads, no open registration, no unapproved VPS/domain purchases**).

---

## 1. Phase 8 Objectives & Execution Tracks

1. **Private Beta Infrastructure Preparation (`infra/`, `signaling-server/`):**
   - Added Caddy v2 TLS/WSS reverse-proxy template (`infra/caddy/Caddyfile`), automated SQLite WAL hot-backup script (`infra/scripts/backup-sqlite.sh`), and `SARA_REGISTRATION_MODE=invite_only` across Compose and `.env.example` templates.
   - Held provisioning cleanly at the repository/template boundary (`No unapproved cloud deployment or purchases`).
2. **Invite-Only Private Beta Access Control (`signaling-server/`, `browser-client/`):**
   - Migrated schema (`002_beta_invites.sql`), changed default `registrationMode` to `'invite_only'`, blocked uninvited registration (`403 INVITE_REQUIRED`), enforced single-use/expiring/revocable/email-bound invite tokens (`POST /api/v1/beta-invites`, `/revoke`), and wired `#reg-invite` into Browser Console (`LoginPage.tsx`).
3. **Monitoring & Operator Diagnostics (`metrics.ts`, `health.ts`, `signalingHub.ts`):**
   - Added DB integrity probe (`database: 'ok'`), non-PII user/device counts, invite rejection counters, pairing/WebRTC rejection counters, and process RSS memory & CPU telemetry on `/api/v1/metrics`.
4. **Windows Host Multi-Session Memory Investigation (`D3D11VideoConverter.cs`, `RemoteDesktopSession.cs`):**
   - Eliminated transient Vortice `ImmediateContext` wrapper accumulation and triggered Gen2 optimized GC on session teardown; benchmarked before/after working-set delta across 5 cycles.
5. **Website, Legal Draft Boundaries & 14-Doc Beta Governance Pack (`website/`, `docs/phase-8/`):**
   - Updated `/beta` page to reflect closed invite-only status cleanly while keeping downloads `Coming Soon` and legal docs explicitly marked drafts.
