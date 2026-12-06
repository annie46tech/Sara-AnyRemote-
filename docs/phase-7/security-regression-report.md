# Sara (AnyRemote) — Security Regression Report (`0.2.0-rc.1`)

**Branch:** `feature/phase-7-release-candidate`  
**Audit Date:** 2026-12-07

---

## 1. Automated Security Regression Matrix

| Threat / Security Control | Verified Behavior | Regression Coverage Location |
| --- | --- | --- |
| **Unauthorized Device Access** | Unpaired `session_offer` rejected with `UNAUTHORIZED_SESSION`; target unknown/revoked pairing returns `TARGET_UNAVAILABLE`. | `signaling-server/test/signaling.test.ts` |
| **Session Ownership / Third-Party Spoof** | Authenticated 3rd device (`attacker`) attempting `session_terminate` or spoofed `from` on `sec-sess-1` receives `UNAUTHORIZED_SESSION` / `SENDER_SPOOFING` without disrupting `pc ↔ mob`. | `signaling-server/test/signaling.test.ts` (added Phase 7) |
| **Pairing-Token & Refresh-Token Replay** | Expired pairing (`ttl = -10s`) marks `'expired'` and does not grant `device_trust_links`; reused JWT refresh token after rotation fails with `HTTP 401`; WS auth nonce reuse fails `REPLAY_DETECTED`. | `signaling-server/test/signaling.test.ts` (added Phase 7) |
| **Revoked Device Immediate Cutoff & Block** | `POST /api/v1/devices/:id/revoke` immediately closes active WS with `4003` and blocks subsequent WS login with `DEVICE_REVOKED`. | `signaling-server/test/signaling.test.ts` |
| **Invalid / Malformed Frames** | Non-JSON text (`not-valid-json{{{`) returns `INVALID_JSON`; truncated/invalid-version binary `WireCodec` frames throw bounds errors safely (`decodeWireMessage`). | `signaling.test.ts` & `browser-client/test/protocol_crypto_ui.test.tsx` (added Phase 7) |
| **WebSocket `Origin` Validation (CSWSH)** | Disallowed browser `Origin` rejected cleanly (`HTTP 403` `ORIGIN_FORBIDDEN`) during upgrade; configured web origins and native sockets omitting `Origin` succeed. | `signaling-server/test/signaling.test.ts` |
| **Browser XSS & CSRF / Token Hygiene** | React auto-escapes untrusted input (`<img src=x onerror=...>` yields zero `<img>` nodes and zero script execution); JWT tokens reside strictly in React memory (`localStorage.length === 0`); browser refresh clears session cleanly (`/dashboard` -> `/login`). | `protocol_crypto_ui.test.tsx` & `browser_compat_matrix.mjs` |
| **TURN Secret Isolation & Expiry** | `IceConfigProvider` issues ephemeral HMAC-SHA1 credentials (`SARA_TURN_TTL_SECONDS=300`); `SARA_TURN_SHARED_SECRET` never appears in API JSON, DOM, or logs; SSRF IP ranges denied in `infra/coturn/turnserver.conf`. | `signaling.test.ts` & `browser_e2e.mjs` |
| **DTLS Fingerprint Pinning & E2E HPKE** | HPKE Base (`ChaCha20-Poly1305`) seals SDP/ICE under `info="anyremote-signaling-v1"`; tampered QR URIs and mismatched DTLS fingerprints fail cleanly. | `AnyRemote.Tests` + `protocol_crypto_ui.test.tsx` |
| **`ReleaseAllInputs()` & Network Interrupt Cleanup** | Unconditionally releases held keys/buttons on `blur`, `session_terminate`, `DisposeAsync()`, ICE restart, and Android `AppLifecycleState.paused`. Verified `ActiveKeys=0 ActiveButtons=None` across all E2E runs. | `real_windows_browser_e2e.mjs` + `perf_and_stability_e2e.mjs` |
