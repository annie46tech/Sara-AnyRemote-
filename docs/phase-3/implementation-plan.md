# Sara (AnyRemote) — Phase 3 Implementation Plan

**Branch:** `feature/phase-3-signaling`  
**Baseline Commit:** `5b76473` (`main`)

## Milestone Checklist

1. **Phase 3.1 — Architecture & Specifications (`docs/phase-3/`)**
   - Write all 8 architecture specs covering controlled **Sara (AnyRemote)** branding, stack selection, signaling wire compatibility, authentication, SQLite->PostgreSQL DB schema, REST/WS APIs, deployment split, and threat model.
   - Commit Milestone 1 (`docs: add Phase 3 signaling architecture and security specs`).

2. **Phase 3.2–3.5 — `signaling-server/` Implementation**
   - Initialize TypeScript project (`package.json`, `tsconfig.json`, `vitest.config.ts`, `.env.example`, `.gitignore`).
   - Implement Config validation (`zod`) + STUN/TURN prep interface (`IceConfigProvider`).
   - Implement SQLite persistence (`node:sqlite`, SQL migration `001_initial.sql`, users, devices, pairings, trust links, sessions, revocations, replay nonces, audit logs).
   - Implement Auth & Crypto helpers (`scrypt`, JWT HMAC-SHA256, `Ed25519` verify, Crockford Base32 `deriveDeviceId`, timestamp + nonce replay checks).
   - Implement REST v1 routes (`/api/v1/health`, `/auth/*`, `/devices/*`, `/pairings/*`, `/sessions/*`, `/ice-config`) + Rate limiting + Structured logging.
   - Implement WebSocket hub (`/ws`, `/v1/ws`) with `SignalingEnvelope` routing, presence, pairing coordination, session ownership checks, heartbeats/timeouts, reconnection eviction, revocation disconnect, and WS frame rate limiting.
   - Commit Milestone 2 (`feat(signaling-server): implement Sara WebSocket signaling, auth, and SQLite persistence`).

3. **Phase 3.6 — Vercel Deployment Preparation (`website/` & `docs/deployment/`)**
   - Add `website/vercel.json` with SPA rewrites and security headers matching `public/_headers`.
   - Write `docs/deployment/vercel-deployment.md`.
   - Verify `website` `typecheck`, `test`, `build`.
   - Commit Milestone 3 (`chore(website): add Vercel deployment config and guide`).

4. **Phase 3.7 — Server & Cross-Client Integration Testing**
   - Run automated tests covering all 12 server behaviors (registration, auth, pairing, session creation, unauthorized rejection, invalid JSON/envelope rejection, device revocation, heartbeat timeout, reconnection, rate limiting, concurrent sessions, database restart persistence).
   - Run cross-client integration test verifying C# `SignalingClient.cs` (`host-windows`) and Dart `SignalingEnvelope` compatibility vectors against `signaling-server`.
   - Commit Milestone 4 (`test: verify signaling-server suite and host/client protocol compatibility`).
