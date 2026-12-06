# Sara (AnyRemote) — Privacy, Data Handling & Legal Readiness Review

**Phase:** 9 — External Pilot Enablement & Production Infrastructure  
**Legal Document Status:** **DRAFT ONLY** ([privacy-policy-draft.md](file:///G:/Anydesk/docs/phase-6/privacy-policy-draft.md) and [terms-of-use-draft.md](file:///G:/Anydesk/docs/phase-6/terms-of-use-draft.md) remain clearly marked **Draft** pending legal review prior to public launch).

---

## 1. Phase 9 Engineering Privacy Implementations (`PASS` & Automated-Tested)

In addition to Phase 3–8 cryptographic isolation (no video/input decryption on signaling/TURN, memory-only JWTs in `browser-client/`, hashed `scrypt` passwords, and SHA-256 refresh tokens), Phase 9 implemented **self-service GDPR/CCPA user rights APIs** inside `signaling-server`:

1. **User Data Portability / Export — `GET /api/v1/auth/export`**
   - Protected by `requireAuth` (JWT bearer verification + expiry validation).
   - Backed by `DatabaseStore.exportUserData(userId)` in [database.ts](file:///G:/Anydesk/signaling-server/src/db/database.ts).
   - Returns JSON containing the caller's profile (`id`, `email`, `displayName`, `role`, `createdAt`), owned devices (`devices`), active `trustLinks`, recorded `sessions`, and caller `recentAudits`.
   - **Verified Secret Redaction:** Explicitly excludes `passwordHash` and `user_sessions.refresh_token_hash`.
   - Records `user_data_exported` audit entry.
2. **Self-Service Account Deletion & Right to Erasure — `DELETE /api/v1/auth/account`**
   - Protected by `requireAuth` plus **mandatory password re-verification** (`403 INVALID_PASSWORD` if wrong) inside [auth.ts](file:///G:/Anydesk/signaling-server/src/routes/auth.ts).
   - Executes atomically inside SQLite `BEGIN IMMEDIATE ... COMMIT` (`DatabaseStore.deleteUserAccount`):
     1. Revokes every owned device (`revoke_at`, terminates active/requested sessions, revokes trust links) and overwrites `devices.device_name` to `'Deleted Device'` (erasing hostname PII while keeping the public-key revocation tombstone so compromised keys cannot re-register).
     2. Scrubs matching `beta_invites.invited_email` entries (`NULL`).
     3. Deletes the `users` row (`ON DELETE CASCADE` deletes `user_sessions`; `ON DELETE SET NULL` clears `owner_user_id`, `revoked_by_user_id`, and `created_by_user_id`).
     4. Writes an anonymized `'account_deleted'` audit record (`actorType: 'system'`).
   - Immediately closes any open WebSocket connections for the deleted user's devices with close code **`4003 Account deleted`**.

---

## 2. Retention Schedule & Zero-Media Guarantees

| Data Category | Storage Location | Retention / Expiry Rule | Can Server Read Screen / Keystrokes? |
| :--- | :--- | :--- | :--- |
| **Desktop Video & Input Events** | P2P / TURN DTLS-SRTP (`host-windows` ↔ `browser-client` / `mobile-client`) | **0 seconds retained** (streamed in memory, never recorded server-side) | **No** — end-to-end DTLS-SRTP between paired devices |
| **Signaling SDP / ICE Envelopes** | Ephemeral RAM forwarding + HPKE sealed payloads | Forwarded live; never archived in plaintext | **No** — RFC 9180 HPKE `anyremote-signaling-v1` sealed payload |
| **Replay Protection Nonces** | SQLite `replay_nonces` | **120 seconds** (`runRetentionCleanup()` runs every 60s) | N/A |
| **Pending Pairing Requests** | SQLite `pairing_requests` | **24 hours** (non-approved requests purged by `runRetentionCleanup()`) | N/A |
| **Refresh Tokens (`user_sessions`)** | SQLite (SHA-256 digest only) | **7 days** (rotated on every `/auth/refresh`; invalidated on logout/delete) | N/A |
| **Turn Ephemeral Credentials** | Memory / Client ICE bundle | **300 seconds** (`turnTtlSeconds`, Coturn HMAC-SHA1) | N/A — Coturn sees encrypted SRTP packets only |
| **Device Revocation Tombstones** | SQLite `device_revocations` | Retained to block re-use of revoked Ed25519 fingerprints | N/A — public-key fingerprint only after account delete |

---

## 3. Outstanding Legal & Operator Items Before Public Launch

| Item | Current Status | Owner Needed Before Public Launch |
| :--- | :--- | :--- |
| **Finalize Privacy Policy & Terms of Use** | **Draft** (`docs/phase-6/privacy-policy-draft.md`, `terms-of-use-draft.md`) | Operator legal counsel review; replace `[entity]`, jurisdiction, and privacy contact email placeholders (`privacy@<domain>`). |
| **Expose Export/Delete Buttons in Browser UI Settings** | API endpoints live & tested (`GET /api/v1/auth/export`, `DELETE /api/v1/auth/account`); Browser Settings page UI wiring optional for pilot (`browser-client` untouched in Phase 9 to preserve RC parity) | Add UI trigger buttons cleanly in `SettingsPage.tsx` before public `1.0` launch if non-technical self-service is required in-app. |
| **Website Legal Links & Support Contact** | `/contact` & `/security` published with accurate beta disclosures | Update with finalized legal contact email & jurisdiction once counsel signs off. |
| **Coturn Relay Provider / VPS DPA Disclosure** | Hosting provider unselected (`DigitalOcean` / `Hetzner` / `AWS Lightsail` options documented) | Insert selected cloud infrastructure region (`blr1` / `sgp1` / EU) and sub-processor disclosure into final Privacy Policy. |
