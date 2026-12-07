# Sara (AnyRemote) — Privacy & Legal Gate Status

**Phase:** 10 — Authorized Infrastructure Provisioning & Controlled External Pilot  
**Legal Compliance Claim Status:** **Draft Only — NOT Reviewed by Legal Counsel (Do NOT claim legal compliance)**

---

## 1. Draft Legal Artifacts Preserved Without Premature Finalization

- [privacy-policy-draft.md](file:///G:/Anydesk/docs/phase-6/privacy-policy-draft.md) — **Marked Draft** (contains pending operator entity, jurisdiction, and privacy contact placeholders).
- [terms-of-use-draft.md](file:///G:/Anydesk/docs/phase-6/terms-of-use-draft.md) — **Marked Draft** (pending legal counsel sign-off prior to any public release).

---

## 2. Technical Privacy Controls Verified in Code & Automated Tests

| Requirement | Implementation Verified | Verification Status |
| :--- | :--- | :--- |
| **User Data Export (Portability)** | `GET /api/v1/auth/export` -> `DatabaseStore.exportUserData(userId)` | **PASS (`signaling.test.ts`)** — Returns user profile, devices, trust links, sessions, caller audits; verified absence of `passwordHash` and `refreshToken`. |
| **Account Deletion (Erasure)** | `DELETE /api/v1/auth/account` -> `DatabaseStore.deleteUserAccount(userId)` | **PASS (`signaling.test.ts`)** — Verifies password (`403` on mismatch), deletes `users` & `user_sessions`, scrubs `devices.device_name` -> `'Deleted Device'` + revokes devices (`4003` live WS cutoff), keeps cryptographic `device_revocations` fingerprint block. |
| **Data Retention Cleanup** | `DatabaseStore.runRetentionCleanup()` (`60s` interval) | **Verified in code** — Purges expired `replay_nonces` (`120s` TTL) and unapproved `pairing_requests` older than `24h`. |
| **Client Token Storage** | Browser Console `AuthContext.tsx` | **PASS (`browser_e2e.mjs` + Vitest)** — JWTs kept strictly in JS memory (`localStorage` / `sessionStorage` remain empty). |
| **Telemetry & Logging Opt-In/Redaction** | Fastify logger redaction + `/api/v1/metrics` + `/api/v1/audit-logs` | **PASS (`signaling.test.ts`)** — No silent third-party telemetry SDKs; redacts `authorization` & `cookie` headers; audit logs exclude passwords, tokens, invites, and TURN secrets. |
| **Consent & Visibility** | Windows Host session approval + visible UI bar + `ReleaseAllInputs()` | **PASS (`real_windows_browser_e2e.mjs` + xUnit)** — Consent and disconnect input release remain enforced. |

---

## 3. Legal Gate Before Any External Public Pilot

Public pilot or commercial launch remains blocked on:
1. Legal counsel review of Draft Privacy Policy & Terms of Use.
2. Publishing operator legal entity, governing jurisdiction, abuse/privacy contact email (`privacy@<domain>`), and cloud sub-processor location.
3. Optional UI wiring in `browser-client` Settings page to trigger `/api/v1/auth/export` and `/api/v1/auth/account` directly from the browser (currently REST API endpoints only).
