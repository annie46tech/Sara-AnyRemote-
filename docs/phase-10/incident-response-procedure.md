# Sara (AnyRemote) — Support, Security Disclosure & Incident Response Procedure

**Phase:** 10 — Authorized Infrastructure Provisioning & Controlled External Pilot  
**Applies To:** Windows Host, Android Client, Browser Console, Signaling Server, and Pilot Operations

---

## 1. Severity Classification & Initial Response SLA Targets

| Severity | Examples | Immediate Containment Action |
| :--- | :--- | :--- |
| **SEV-1 (Critical Security / Input Safety)** | Suspected unauthorized host access, stolen device key, consent bypass, stuck input after disconnect, credential/secret leak | Immediately revoke compromised user (`POST /api/v1/admin/users/:userId/revoke`) or device (`POST /api/v1/devices/:deviceId/revoke`), stop `sara-signaling`, preserve audit DB snapshot (`backup-sqlite.sh`), rotate `SARA_JWT_SECRET` / `TURN_SHARED_SECRET`. |
| **SEV-2 (Availability / Data Integrity)** | Signaling crash loop, SQLite corruption alert (`/api/v1/health` reports `database: error`), rate-limit DoS | Halt new sessions, run `PRAGMA integrity_check`, execute [restore-sqlite.sh](file:///G:/Anydesk/infra/scripts/restore-sqlite.sh) from newest verified snapshot, restart service. |
| **SEV-3 (Session Quality / Client Defect)** | Video freeze, WebRTC codec negotiation issue on specific GPU/driver, pairing UX failure | Collect redacted host diagnostic log (`ReleaseAllInputs` / ICE state) and browser console summary (never ask testers for plaintext passwords or keys). |

---

## 2. Step-by-Step Containment Playbook

1. **Terminate Compromised Account / Device Immediately:**
   ```bash
   # Revoke pilot user + all sessions + all owned devices (closes live WS with 4003):
   curl -sS -X POST "$API_URL/api/v1/admin/users/$USER_ID/revoke" \
     -H "Authorization: Bearer $ADMIN_JWT" \
     -H "Content-Type: application/json" \
     -d '{"reason":"Incident containment"}'
   ```
2. **Revoke Unused Beta Invites:**
   ```bash
   curl -sS -X POST "$API_URL/api/v1/beta-invites/$INVITE_ID/revoke" \
     -H "Authorization: Bearer $ADMIN_JWT"
   ```
3. **Preserve Forensics Safely:**
   - Capture `/api/v1/audit-logs` & `/api/v1/metrics` outputs to restricted operator storage (`chmod 600`).
   - Run [backup-sqlite.sh](file:///G:/Anydesk/infra/scripts/backup-sqlite.sh) before performing any database cleanup.
4. **Rotate Infrastructure Secrets (When Deployed):**
   - Generate new `SARA_JWT_SECRET` & `TURN_SHARED_SECRET` (`openssl rand -hex 32`), restart stack; all existing access tokens & TURN credentials invalidate cleanly.
5. **Host-Side Emergency Action for End Users:**
   - Instruct affected host owner to trigger tray **Emergency Disconnect** (sets `RemoteAccessEnabled = false`, terminates active WebRTC peer connection, invokes `Win32InputInjector.ReleaseAllInputs()`) and remove trusted client key from Windows Host trust store.

---

## 3. Responsible Security Vulnerability Disclosure Notice

- Security reports should be routed strictly to an operator-monitored private channel (configured on `/contact` / `SECURITY.md` prior to public launch) rather than public issue trackers until patched.
- Never request or log user passwords, raw session JWTs, Ed25519 private keys, or DPAPI blobs during triage.
