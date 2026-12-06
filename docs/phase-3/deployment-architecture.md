# Sara (AnyRemote) — Deployment & Infrastructure Architecture

**Project:** Sara (AnyRemote)  
**Website Host:** Vercel (Static Vite SPA)  
**Backend Signaling Host:** Stateful Node.js Container Platform (Separate from Vercel)  
**Phase Status:** Deployment preparation & interfaces only — no live public deployment executed in Phase 3.

---

## 1. Platform Separation: Why Vercel Hosts `website/` and NOT `signaling-server/`

| Component | Workload Profile | Hosting Target | Rationale |
| --- | --- | --- | --- |
| **Official Website (`website/`)** | Static Vite SPA (`dist/`), HTML/CSS/JS/PNG assets, edge security headers, SPA fallback rewrites | **Vercel** | Global Edge CDN, native Vite zero-config builds, automated PR preview URLs, strict header injection via `vercel.json`. |
| **Signaling Backend (`signaling-server/`)** | Long-lived RFC 6455 WebSocket connections, heartbeats, in-memory socket map, SQLite/PostgreSQL persistence | **Dedicated Stateful Container Host (Fly.io / Railway / Render / Docker VPS)** | Vercel Serverless Functions are stateless request-scoped functions with execution time limits and **cannot** retain persistent bidirectional WebSocket state across long remote-control sessions. |
| **STUN / TURN Relay (`coturn` — Phase 4)** | Raw UDP/TCP port 3478 & TLS port 5349 + ephemeral UDP media port relay | **Dedicated Regional VPS / VM Nodes (DigitalOcean / Hetzner / Vultr)** | Requires raw UDP socket binding and high bandwidth caps unavailable on static/FaaS hosts. |

---

## 2. Phase 3 Local & Staging Environment Architecture

1. **Local Development (`signaling-server/`):**
   - `npm run dev` or `npm start` starts Fastify 5 on `127.0.0.1:8787` (HTTP `/api/v1/*` + WS `/ws` and `/v1/ws`).
   - Database saved cleanly to `./data/sara-signaling.sqlite` (configurable via `SARA_DB_PATH`).
2. **STUN/TURN Preparation Interface (Phase 3.5):**
   - Configuration module (`IceConfigProvider`) accepts structured environment variables:
     - `SARA_ICE_MODE=disabled` (default in Phase 3) | `stun_only` | `turn_ephemeral`
     - `SARA_STUN_URLS` (empty by default)
     - `SARA_TURN_URLS` (empty by default)
     - `SARA_TURN_SHARED_SECRET` (required if `turn_ephemeral`; refuses startup if `turn_ephemeral` is requested without a non-empty secret!)
     - `SARA_TURN_TTL_SECONDS=300`
   - Phase 3 keeps `SARA_ICE_MODE=disabled` cleanly so no unauthenticated TURN relays or false WAN guarantees exist before Phase 4.

---

## 3. Production Cutover Checklist (For Future Phase 4 Approval)

1. Provision TLS termination (`https://` and `wss://`) on signaling host + database backup strategy (PostgreSQL 16 managed or volume snapshot).
2. Configure `CORS_ORIGIN` on `signaling-server` to allow only `https://<vercel-production-domain>`.
3. Deploy `website/` to Vercel with `VITE_API_BASE_URL` pointing to `https://api.<domain>` (only after commercial signing & backend launch approval).
4. Stand up authenticated `coturn` nodes (`use-auth-secret`) before enabling `SARA_ICE_MODE=turn_ephemeral`.
