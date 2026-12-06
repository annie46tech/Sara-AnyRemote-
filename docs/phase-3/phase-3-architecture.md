# Sara (AnyRemote) — Phase 3 Architecture & Stack Assessment

**Application Nickname:** Sara  
**Underlying Project & Repository Identity:** AnyRemote (`0.2.0-beta.1`)  
**Git Branch:** `feature/phase-3-signaling` (branched from verified baseline `5b76473`)  
**Scope:** Phase 3 Backend Signaling Server, Persistence, Security, STUN/TURN Preparation Interfaces, and Vercel Website Deployment Prep  
**Out of Scope (Phase 4+):** Full `coturn` deployment, public WAN streaming rollout, browser remote desktop UI, public hosting cutover.

---

## 1. Controlled Naming Strategy: Sara (AnyRemote)

To establish the **Sara** identity cleanly without breaking working Windows Host assemblies, Android package identifiers, or verified DPAPI/keystore schemas:

- **Application-Facing Identity (Phase 3+ Additions):** Use **Sara (AnyRemote)** in API documentation, signaling service metadata (`/api/v1/health` reports `service: "sara-signaling"`, `project: "AnyRemote"`), deployment guides, and new user-facing architectural documentation.
- **Preserved Underlying Identifiers:** Keep existing binary names, C# namespaces (`AnyRemote.*`), Android application ID (`com.anyremote.anyremote_mobile`), `anyremote://pair` URI scheme, tray storage paths (`%LOCALAPPDATA%\AnyRemote`), and `SignalingEnvelope` cryptographic prefixes (`"auth|..."`, `"pair-req|..."`, `"session|..."`) untouched so Phase 1–2 compatibility and tests remain intact.

---

## 2. Technology Stack Evaluation & Justification

| Candidate Stack | Strengths | Concerns for Sara Phase 3 | Decision |
| --- | --- | --- | --- |
| **Node.js 22 + TypeScript + Fastify 5 + `@fastify/websocket`** | Matches `website/` TypeScript tooling & `docs/planning/backend-architecture.md`; high-throughput HTTP + native RFC 6455 WebSocket routing; schema-driven validation (`zod`); zero mismatch with JSON `SignalingEnvelope`. | Requires stateful long-lived Node process (cannot run WS hub on serverless edge functions). | **Selected** |
| **Go (net/http + gorilla/ws)** | Low memory footprint and strong concurrency. | Introduces a second toolchain (`go.mod`) disconnected from the existing TS website & planning specs. | Rejected |
| **.NET 10 ASP.NET Core** | Shares C# types with `host-windows/`. | Heavier container footprint on hobby/starter PaaS tiers and diverges from Node/TS planning spec. | Rejected |

### Persistence Evaluation

- **Runtime Database (`node:sqlite` + Repository Interface -> PostgreSQL 16 Migration Path):**
  - Node.js v22 includes a native, zero-C++-build SQLite engine (`node:sqlite`) providing real on-disk ACID persistence across server restarts without fragile native module compilation (`better-sqlite3`/`node-gyp`) on Windows or containers.
  - All SQL queries are encapsulated inside a typed repository layer (`DatabaseStore`) paired with forward-only SQL migrations and `PRAGMA foreign_keys = ON`.
  - Schema types and normalized relationships (`users`, `devices`, `pairing_requests`, `sessions`, `device_trust_links`, `device_revocations`, `audit_logs`, `replay_nonces`) align directly with `docs/planning/database-schema.md` so transitioning to multi-node PostgreSQL 16 + Redis in Phase 4 requires only swapping the repository adapter.

---

## 3. High-Level System Architecture

```mermaid
flowchart LR
    WIN["Windows Host<br/>SignalingClient.cs<br/>Ed25519 + X25519 + WGC/AMF"] -->|WSS /ws & HTTPS /api/v1| SIG["Sara (AnyRemote)<br/>Signaling Server<br/>Fastify + WebSocket"]
    MOB["Android Client<br/>RemoteSessionController<br/>Ed25519 + X25519 + Flutter"] -->|WSS /ws & HTTPS /api/v1| SIG
    SIG --> DB[("SQLite Store<br/>users, devices, pairings,<br/>sessions, revocations, audits")]
    SIG -.->|"Phase 3.5 Prep Interface<br/>(Disabled / Local LAN Only)"| ICE["IceConfigProvider<br/>Future STUN / TURN Hook"]
    WEB["Official Website (website/)<br/>Vercel Static CDN"] -.->|"Phase 4 Public API"| SIG
```

---

## 4. Reusable Existing Components Verified in Code

1. **`SignalingEnvelope` & `SignalingClient.cs` (`host-windows/src/AnyRemote.Network/Signaling/`):** Outbound WebSocket client sending `register` -> signing `auth_challenge` (`"auth|<deviceId>|<nonce>|<ts>"`) -> consuming `auth_ok` -> exchanging `pair_request`, `pair_approved`, `pair_rejected`, `session_offer`, `session_answer`, `session_rejected`, `ice_candidate`, `ice_restart`, and `revoke_peer`.
2. **`SignalingMessages` & `LanSignalingClient` (`mobile-client/lib/`):** Identical JSON envelope structure (`type`, `from`, `to`, `sessionId`, `nonce`, `signature`, `sealedPayload`, `payload`, `iceServers`, `timestamp`).
3. **Cryptographic Primitives:** Ed25519 identity (`DeviceIdentity`), Crockford Base32 Device ID derivation (`PC-XXXX-XXXX`, `MOB-XXXX-XXXX`), RFC 9180 HPKE Base Mode (`ChaCha20-Poly1305`), 6-digit SAS verification, DTLS fingerprint checks, and `ReleaseAllInputs` failsafe.
