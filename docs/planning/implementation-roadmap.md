# AnyRemote — Phased Implementation Roadmap (Option C)

**Current Status:** Architecture Planning Phase Complete — **Waiting for User Approval Before Coding.**  
**Gating Policy:** Existing `host-windows/` and `mobile-client/` functionality must remain unbroken at every step; public remote connectivity and beta downloads stay gated behind verification & security sign-off.

---

## Phase 0 — Architecture & Schema Review Gate *(Current Step)*
- Inspect existing repository (`existing-system-audit.md`) — **Done**.
- Deliver 8 architectural planning documents (`docs/planning/*.md`) — **Done**.
- **Exit Criteria:** User reviews and approves the Option C architecture, DB schema, security model, and website design.

---

## Phase 1 — Physical Android Device Sign-Off & Windows Installer Packaging
*(Completes release-readiness prerequisites before publishing downloads on the website.)*
1. Execute remaining Milestone 2 verification checklist on a **physical Android phone** connected over Wi-Fi + clean desktop Notepad window (mouse/clicks/typing/scroll/telemetry/disconnect/reconnect).
2. Switch Android release build signing from debug key to a secure CI/local release keystore; package `host-windows` into a signed `.msi`/`.exe` installer (`host-windows/installer/`).
- **Exit Criteria:** Verified signed `.msi`/`.exe` and `.apk` release artifacts with recorded SHA-256 hashes.

---

## Phase 2 — Website, Documentation Portal & Verified Download Center (`website/` + Static/Release Metadata)
1. Scaffold `website/` (`React 19 + TypeScript + Vite + Tailwind + Radix UI`) completely separate from `host-windows/` and `mobile-client/`.
2. Build public pages with Light/Dark themes and responsive desktop/mobile design:
   - **Home**, **Features**, **Downloads** (serving only verified artifacts from Phase 1), **How It Works**, **Documentation**, **Security & Privacy**, **Beta Testing Overview**, **Contact / Feedback**.
3. Verify responsive layouts, accessibility, SEO meta tags, and zero bundled secrets.
- **Exit Criteria:** Production static build passes Playwright/Vitest UI checks cleanly.

---

## Phase 3 — Backend Foundation, Accounts & Privacy-Preserving Beta Platform (`signaling-server/`)
*(Remote WebRTC connectivity remains DISABLED via `FEATURE_PUBLIC_REMOTE_CONNECT=false` until Phase 4 Security Review passes.)*
1. Scaffold `signaling-server/` (`Node.js 22 + TypeScript + Fastify 5 + Zod + PostgreSQL 16 + Redis 7`).
2. Run initial SQL migrations (`users`, `user_sessions`, `devices`, `telemetry_consents`, `telemetry_samples`, `crash_reports`, `feedback_submissions`, `app_releases`).
3. Implement Account Auth (`Argon2id`, JWT + rotating `HttpOnly` refresh cookies, optional TOTP MFA), Release API, Feedback/Bug intake, explicit Consent Ledger (grant/withdraw + purge), and Developer Beta Analytics Dashboard (`/dev/analytics`).
4. Wire `website/` Login, Registration, Profile, Feedback, and Beta Dashboard views.
- **Exit Criteria:** Backend integration test suite (`Vitest`/`Supertest`) verifies auth, consent gating (`403` when opted out, purge on withdrawal), and rate limits.

---

## Phase 4 — Remote Signaling (`wss://`), `coturn` Infrastructure & Security Review Gate
1. Implement `wss://.../ws` signaling module inside `signaling-server/` matching `SignalingClient.cs` (`auth_challenge` -> `auth_response` -> `auth_ok`, `device_trust_links`, Redis presence, blind HPKE relay, ephemeral TURN HMAC minting).
2. Provision staging `coturn` instance (`UDP/TCP 3478` + `turns: 443`) with strict `denied-peer-ip` SSRF blocks and `max-bps` quotas.
3. Conduct **Mandatory Pre-Launch Security Audit:**
   - Penetration & IDOR authorization tests across accounts/devices,
   - `coturn` SSRF & replay attack verification,
   - Live revocation & Stuck-Key Safety tests.
4. Enable opt-in WAN `wss://` enrollment in `host-windows/` (`HostSettings` + `TrayApp` "Link Account") and `mobile-client/` (`wss://` enforcement for remote sessions while preserving offline LAN mode).
- **Exit Criteria:** User explicitly approves Security Review Gate before enabling `FEATURE_PUBLIC_REMOTE_CONNECT=true`.

---

## Phase 5 — Browser Remote Desktop Client (`website/src/remote-client/`)
1. Implement TypeScript `WireCodec` (`v1`, validated against `shared/protocol/test-vectors/wire-vectors.json`), Ed25519 + RFC 9180 HPKE (`@noble/curves` + `@noble/ciphers` + WebCrypto), and WebRTC `SAVPF` Offerer engine.
2. Build Browser Remote Control UI (`/remote/:hostId`): live H.264 `<video>`, Direct Cursor & Pointer-Lock modes, CSS zoom + inverse coordinate mapper, Physical/IME Keyboard + Floating OS Shortcut Bar (`Ctrl/Alt/Shift/Win/Esc`), Wheel normalization, Permission-gated Clipboard, Fullscreen + `Keyboard.lock()`, and live `getStats()` HUD.
3. Run cross-browser E2E test matrix (Chrome, Edge, Firefox, Safari) against live Windows Host over both STUN P2P and `coturn` TLS `443` relay.
- **Exit Criteria:** Verified browser ↔ Windows Host `1080p` streaming, input injection, disconnect stuck-key safety, and ICE restart recovery.

---

## Phase 6 — Public Beta Launch & Continuous Operations
1. Deploy production CDN (`website/`), Fastify API/WSS + PostgreSQL + Redis, multi-region/staging `coturn`, and signed R2/CDN downloads.
2. Enable `FEATURE_PUBLIC_REMOTE_CONNECT=true` incrementally (invite/beta wave -> open public beta).
3. Monitor Beta Dashboard (`connection_success`, `RTT`, `host_fps`, `client_fps`, `bitrate_kbps`, `packet_loss_pct`, `crash_reports`) and iterate on ABR tuning and iOS client readiness.
