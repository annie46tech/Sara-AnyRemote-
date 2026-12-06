# Sara (AnyRemote) — Phase 5 Browser Client Security Audit

**Date:** 2026-12-07  
**Audited Code:** `browser-client/`, `signaling-server/` browser endpoints, `website/` integration link

---

## 1. Storage, Token & Key Isolation

- **Zero `localStorage` Credentials:** Both `AuthContext.tsx` and `identity.ts` strictly avoid `localStorage` and `sessionStorage`. Verified during live Playwright registration (`window.localStorage.length === 0`).
- **In-Memory JWTs & Expiry:** `accessToken` and `refreshToken` live solely in React component heap memory with automatic expiry countdown/refresh and explicit `/api/v1/auth/logout` revocation.
- **IndexedDB Keypair Storage:** Browser `Ed25519`/`X25519` keys reside in IndexedDB (`sara-browser-keystore`); only public keys are sent to `signaling-server/` (`POST /api/v1/devices`).
- **Zero TURN Shared Secrets in Browser:** Ephemeral TURN credentials are minted server-side via `GET /api/v1/ice-config`; raw shared secrets never appear in network payloads, JS bundles, or DOM (`turnSecretNeverLeaked: true` verified).

## 2. Transport, XSS, CSP & Revocation Controls

- **CSP (`browser-client/index.html` & `vercel.json`):** Restricts `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, and enforces `https:` / `wss:` in `vercel.json` production headers.
- **TLS Policy Guard:** `validateEndpointConfig()` blocks plaintext `http://` and `ws://` for `cloudStaging` and `production` presets (`protocol_crypto_ui.test.tsx`).
- **Dual-Layer Verification Preserved:** Signaling server enforces `Ed25519` challenge auth, replay nonces, trust links, and immediate `4003` disconnect on device revocation; Windows Host independently checks DTLS fingerprint & DataChannel `session_auth`.
- **Dependencies (`npm audit --omit=dev`):** **0 production vulnerabilities** across all `browser-client` runtime packages (`@noble/curves`, `@noble/ciphers`, `@noble/hashes`, React, Radix UI, React Router 7).
