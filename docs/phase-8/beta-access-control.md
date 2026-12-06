# Sara (AnyRemote) — Private Beta Access Control Architecture

**Enforcement Default:** `SARA_REGISTRATION_MODE=invite_only` across `signaling-server/src/config/env.ts`, `infra/docker-compose.yml`, and `.env.example`.

---

## 1. Access Control & Invite Lifecycle Guarantees

| Requirement | Enforced Code Control | Verification Evidence |
| --- | --- | --- |
| **No Public Open Registration** | `POST /api/v1/auth/register` rejects requests without `inviteCode` when `registrationMode === 'invite_only'` (`HTTP 403 INVITE_REQUIRED`). | `signaling.test.ts` (`openAttempt.status === 403`) |
| **Single-Use / Bounded Invites** | `beta_invites` (`migrations/002_beta_invites.sql`) enforces `uses_count < max_uses` via atomic `UPDATE ... WHERE uses_count < max_uses`; default `maxUses = 1`. | `signaling.test.ts` (2nd use -> `HTTP 403`) |
| **Expiring Invites** | `consumeBetaInvite` verifies `Date.parse(expires_at) > Date.now()`; default TTL = `72h` (configurable `1–720h`). | `database.ts` |
| **Optional Email Binding** | Issuing invite with `invitedEmail` rejects any mismatched email case-insensitively (`403 INVITE_INVALID`). | `signaling.test.ts` (`wrongEmailRes.status === 403`) |
| **Revocable Before Use** | Operators (`admin` / `developer` roles only) can call `POST /api/v1/beta-invites/:id/revoke`; revoked tokens return `403 INVITE_INVALID`. | `signaling.test.ts` (`revokedAttempt.status === 403`) |
| **Hashed Secret Storage** | Plaintext `sara-beta-...` invite code is returned **only once** at mint time; SQLite stores `sha256Hex(code)` in `code_hash`. | `routes/invites.ts` |
| **Safe Error Responses** | Missing/invalid/expired/revoked/email-mismatched codes all return generic `403 INVITE_INVALID` externally without leaking why or enumerating tester emails, while writing sanitized internal `audit_logs`. | `routes/auth.ts` |
| **Operator Privilege Gate** | Non-operator roles (`tester`, `user`) calling `POST`/`GET /api/v1/beta-invites` receive `403 FORBIDDEN`. | `routes/invites.ts` & `signaling.test.ts` |
| **Host Pairing & Ownership Gate** | Session signaling (`session_offer`) requires active `device_trust_links`, non-revoked sender/target, server-side ownership checks on device/pairing REST routes, plus local Windows `DpapiTrustStore` host approval (`PairingApprovalRequested`). | `HostSessionCoordinator.cs` + `signalingHub.ts` |
