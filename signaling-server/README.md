# Sara (AnyRemote) Signaling Server

Persistent Fastify 5 + WebSocket + SQLite signaling and coordination service (`v1`) compatible with the AnyRemote Windows Host (`SignalingClient.cs`) and Android Client (`SignalingEnvelope`).

## Local Setup

1. Requires **Node.js >= 22.12** (uses native `node:sqlite` zero-compile database engine).
2. Install dependencies:
   ```powershell
   cd signaling-server
   npm install
   ```
3. Copy `.env.example` to `.env` and customize `SARA_JWT_SECRET` for non-test environments.
4. Run automated checks & tests:
   ```powershell
   npm run typecheck
   npm test
   npm run build
   ```
5. Start locally:
   ```powershell
   npm run dev
   ```
   - Health check: `GET http://127.0.0.1:8787/api/v1/health`
   - WebSocket endpoint: `ws://127.0.0.1:8787/ws` (or `/v1/ws`)

## Phase 3 Boundaries

- Default ICE setting is `SARA_ICE_MODE=disabled` (`iceServers: []`).
- No public `coturn` relay or WAN connectivity is enabled in Phase 3.
