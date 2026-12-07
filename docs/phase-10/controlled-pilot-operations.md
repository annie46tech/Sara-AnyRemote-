# Sara (AnyRemote) — Controlled Pilot Operations & Governance Guide

**Phase:** 10 — Authorized Infrastructure Provisioning & Controlled External Pilot  
**Pilot Scope Enforced:** **Local / LAN Pilot Preparation Only** (**Zero external pilot invites created or distributed**)

---

## 1. Verified Operator Access Control & Revocation Capabilities

All operator controls below were verified in [signaling.test.ts](file:///G:/Anydesk/signaling-server/test/signaling.test.ts) (`17/17` passed):

| Control Capability | Endpoint / Mechanism | Verified Outcome |
| :--- | :--- | :--- |
| **Invite-Only Default Mode** | `SARA_REGISTRATION_MODE=invite_only` (`POST /api/v1/auth/register`) | Rejects uninvited signups (`403 INVITE_REQUIRED`). |
| **Invite Lifecycle (Single-Use, Email Lock, Expiry, Revocation)** | `POST /api/v1/beta-invites`, `POST /api/v1/beta-invites/:id/revoke` | Rejects mismatched email (`403`), blocks replay/reuse (`403`), rejects expired codes (`403`), enforces operator/admin role (`403` for testers). |
| **Operator Account Revocation (Added Phase 10)** | `POST /api/v1/admin/users/:userId/revoke` (`admin` role only) | Atomically disables user (`disabled_at`), revokes all refresh sessions, revokes owned devices, closes live WebSockets (`4003`), blocks login & token refresh (`401`), and prevents self-revocation (`400 SELF_REVOKE_DISALLOWED`). |
| **Owner / Admin Device Revocation** | `POST /api/v1/devices/:deviceId/revoke` | Closes live WebSocket (`4003`), revokes trust links, terminates active session rows, and blocks re-registration (`403`). |
| **Secret-Free Audit Stream** | `GET /api/v1/audit-logs` (`admin`/`developer` only) | Verified JSON stream omits passwords, password hashes, JWT secrets, refresh tokens, invite secrets, and TURN shared secrets. |
| **Host Local Consent & Kill Switch** | Windows Host tray / `HostSessionCoordinator` | Preserves host approval gates, visible active indicator, emergency disconnect, and automatic `ReleaseAllInputs()`. |

---

## 2. Controlled Pilot Limits & Suspension Criteria (Policy Ready)

If/when the operator launches a local/LAN pilot (or later approves cloud hosting):
- **Pilot Cohort Cap:** Maximum **`5–10` explicitly authorized local testers / `20` registered devices**, `1` single-use email-bound `sara-beta-...` invite per tester (`72`-hour expiry).
- **Zero Public Downloads:** Binaries remain offline/out-of-band with verified SHA-256 only; `website/` `/downloads` stays Coming Soon.
- **Automatic Pilot Suspension Triggers:** Any report of stuck keyboard/mouse inputs after disconnect (`ReleaseAllInputs()` failure), unexpected crash/memory leak, unauthorized access/brute-force anomaly in `/api/v1/audit-logs`, or unintended host consent bypass triggers immediate suspension (`POST /api/v1/admin/users/:userId/revoke` + stopping signaling service).

---

## 3. Pilot Tester Feedback Template

Testers record observations using this structured template (paired with [beta-feedback-guide.md](file:///G:/Anydesk/docs/phase-8/beta-feedback-guide.md)):

```markdown
- Tester ID / Date / Build: (e.g. `0.2.0-rc.1`, Windows Host + Chrome 158 / Edge / Firefox)
- Network Type: [Local LAN Wi-Fi / Ethernet / Other]
- Binary SHA-256 Verified Before Install?: [Yes / No]
- Pairing Flow Tested: [QR + SAS / Manual 6-digit / Account Link]
- Video Quality & Latency Observed: (Resolution, FPS overlay, smoothness)
- Input Fidelity Check: (Clicks, scroll, typing, Alt/Ctrl release on tab switch/disconnect)
- Severity & Reproduction Steps (Attach redacted logs only — NEVER share JWTs, passwords, or private keys)
```
