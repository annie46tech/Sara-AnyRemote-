# Sara (AnyRemote) — Phase 4 Cloud Security Assessment

**Date:** 2026-12-07  
**Audited Surface:** `signaling-server/`, `infra/`, `host-windows/`, `mobile-client/`, Live `https://sara-anyremote-site.vercel.app`

---

## 1. Enforced Protocol & Transport Rules

1. **TLS Enforcement on Cloud Endpoints:**
   - **Windows Host (`HostSettings.ResolveEffectiveSignalingUrl()`):** Throws `InvalidOperationException` if `CloudStaging` or `Production` uses plaintext `ws://`. Only `LocalDev` permits loopback `ws://127.0.0.1` / `localhost`.
   - **Android Client (`ConnectivityProfile`):** `ConnectivityProfile.cloudStaging()` and `ConnectivityProfile.production()` throw `ArgumentError` if `wss://` is missing.
2. **TURN Relay Security:**
   - Server refuses startup if `SARA_ICE_MODE=turn_ephemeral` without non-empty `SARA_TURN_SHARED_SECRET` and `SARA_TURN_URLS`.
   - Ephemeral HMAC credentials verified in automated test (`signaling.test.ts`), confirming the raw shared secret never leaks in `/api/v1/ice-config` or `session_offer`.
3. **RBAC on Monitoring Endpoints:**
   - `GET /api/v1/metrics` and `GET /api/v1/audit-logs` enforce both valid JWT AND `role IN ('admin', 'developer')` (`403 Forbidden` verified for standard users).
4. **Structured Log Redaction:**
   - Pino logger redacts `req.headers.authorization` and `req.headers.cookie`. Audit events record outcomes without passwords, private keys, JWT strings, or decrypted SDP content.
5. **Vercel Production Website Headers Verified Live:**
   - Verified CSP (`script-src 'self'`, `object-src 'none'`), HSTS, `X-Frame-Options: DENY`, `nosniff`, and `Permissions-Policy` over HTTPS.
