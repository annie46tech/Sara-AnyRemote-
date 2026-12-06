# Sara (AnyRemote) — Phase 9 Completion Report

**Branch:** `feature/phase-9-external-pilot`  
**Release Candidate Version:** `0.2.0-rc.1` (Windows Host installer & Android APK untouched and bit-for-bit verified)  
**Final Verdict:** **Ready for external pilot — approval required to provision infrastructure.**

---

## 1. Summary of Phase 9 Changes

- **Privacy Self-Service Rights (`signaling-server/`):**
  - Added `DatabaseStore.exportUserData(userId)` and transactional `DatabaseStore.deleteUserAccount(userId)` inside [database.ts](file:///G:/Anydesk/signaling-server/src/db/database.ts).
  - Exposed `GET /api/v1/auth/export` and password-verified `DELETE /api/v1/auth/account` inside [auth.ts](file:///G:/Anydesk/signaling-server/src/routes/auth.ts) (wired to `SignalingHub.disconnectDevice(..., 4003, 'Account deleted')` inside [app.ts](file:///G:/Anydesk/signaling-server/src/app.ts)).
- **Production Infrastructure Scripts (`infra/scripts/`):**
  - Added UFW VPS firewall script [setup-ufw-firewall.sh](file:///G:/Anydesk/infra/scripts/setup-ufw-firewall.sh) allowing SSH/HTTP/HTTPS/STUN/TURN/TURNS/UDP relay ports while explicitly blocking direct public port `8787/tcp`.
  - Added disaster-recovery SQLite restore script [restore-sqlite.sh](file:///G:/Anydesk/infra/scripts/restore-sqlite.sh) with `PRAGMA integrity_check` verification and quarantine preservation.
- **Automated Reliability & Security Verification (`browser-client/e2e/`, `signaling-server/test/`):**
  - Added [reliability_drill.mjs](file:///G:/Anydesk/browser-client/e2e/reliability_drill.mjs) verifying real Windows Host automatic reconnection across signaling server restart, clean `pagehide` session teardown + `ReleaseAllInputs()` on browser refresh, Session #2 reconnection, mid-session device revocation (`4003` WS disconnect), and permanent re-registration denial (`403`).
  - Expanded [signaling.test.ts](file:///G:/Anydesk/signaling-server/test/signaling.test.ts) (`16` total tests) covering GDPR export redaction, account deletion + WS `4003` termination, expired JWT `401`, and Coturn HMAC-SHA1 TTL expiration.
- **Documentation (`docs/phase-9/`):** Authored all **12 Phase 9 deliverables** covering hosting INR budgets, VPS/Caddy/Coturn architecture, live WAN test plan, physical Android readiness, Windows Authenticode pricing comparison, beta operator playbook, privacy/legal draft audit, reliability results, RC checksum verification, and explicit operator approval gates.

---

## 2. Honest Boundaries & Remaining Operator Actions

1. **No External WAN / Physical Android Sign-Off Yet (`Not Tested`):** Real-world cross-carrier NAT traversal / Coturn relay (`WAN-01`..`WAN-06`) and physical Android OEM field tests (`0` phones connected via `adb devices -l`) cannot complete until VPS infrastructure is approved/provisioned and a physical handset is tested.
2. **Windows Installer Remains Unsigned (`NotSigned`):** `AnyRemote-Host-Setup-0.2.0-rc.1.exe` remains intentionally unsigned pending paid commercial Authenticode approval (~₹940/mo Azure Artifact Signing or OV/EV Cloud HSM); public website downloads remain gated.
3. **Legal Drafts Remain `Draft`:** Privacy Policy and Terms of Use retain draft notices pending legal counsel sign-off.
4. **Zero Spend & Zero External Invites:** Zero cloud servers purchased, zero certificates bought, zero remote pushes performed, and zero external beta invites distributed.
