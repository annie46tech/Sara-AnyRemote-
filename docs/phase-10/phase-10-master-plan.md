# Sara (AnyRemote) — Phase 10 Master Plan: Authorized Infrastructure Gate & Controlled Pilot

**Branch:** `feature/phase-10-controlled-pilot` (from Phase 9 commit `939e466`)  
**Release Candidate Version:** `0.2.0-rc.1` (client installers preserved cleanly; signaling server hardened locally)  
**Cost Policy Enforced:** **`₹0 / $0.00`** — User explicitly declined paid cloud spend (`"i dont want to spend money on it"`).

---

## 1. Phase 10 Scope Under Zero-Spend Stop Rule

| Section | Activity | Phase 10 Execution Mode | Status |
| :--- | :--- | :--- | :--- |
| **1. Audit & Branch** | Repo audit, git history, `0.2.0-rc.1` checksum/signature check, `adb devices -l`, branch `feature/phase-10-controlled-pilot`. | Executed locally | **Complete** |
| **2. Infrastructure Approval Gate** | Present INR budget, evaluate zero-cost options, **STOP** paid VPS/domain purchases. | Enforced zero-spend stop gate | **Complete (Paid VPS Declined)** |
| **3. Production Deployment** | Deploy VPS (`Docker + Caddy + Coturn + SQLite`). | Stopped cleanly per zero-spend gate (`website/` stays free on Vercel `₹0`) | **Blocked (No Paid VPS)** |
| **4. Production Security Verification** | Verify all local controls (invite-only, operator revocation, audit redaction, rate limits, `4003` cutoff, CORS/Origin guard, `ReleaseAllInputs()`, UFW/backup scripts). | Local & automated verification complete; remote VPS TLS live probe blocked | **Partial (`Local PASS` / `Live VPS Blocked`)** |
| **5. Real WAN & TURN Testing** | Execute `WAN-01`..`WAN-06`. | Blocked without deployed external VPS + Coturn | **Blocked / Not Tested** |
| **6. Physical Android Validation** | Execute physical device tests via ADB. | Checked `adb devices -l` (`0` attached); blocked on hardware availability | **Blocked / Not Tested** |
| **7. Windows Code Signing** | Commercial Authenticode signing. | Stopped per zero-spend gate (`NotSigned` preserved intact) | **Blocked (No Cert Spend)** |
| **8. Controlled Pilot Operations** | Added `POST /api/v1/admin/users/:userId/revoke` + secret-free audit tests, pilot cap & suspension triggers, feedback template, incident runbook. Zero invites distributed. | Executed locally | **Complete (Local Pilot Ready)** |
| **9. Privacy & Legal Gate** | Preserved Draft policies, verified `/auth/export`, `/auth/account`, retention cleanup, zero silent telemetry. | Executed locally (`Draft` preserved) | **Complete (`Pending Legal Counsel`)** |
| **10. Release Candidate Management** | Preserved `0.2.0-rc.1` binaries untouched & checksum-verified. | Executed locally | **Complete** |
| **11–13. Docs, Tests, Git & Report** | 12 docs in `docs/phase-10/`, full regression suites after final edits, local commits (no push), final verdict. | Executed locally | **Complete** |
