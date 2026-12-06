# Sara (AnyRemote) — External Pilot Operator Approval Checklist & Gate Status

**Phase:** 9 — External Pilot Enablement & Production Infrastructure  
**Current Verdict:** **Ready for external pilot — approval required to provision infrastructure.**  
**Zero Paid Resources Purchased | Zero Public Binaries Published | Zero External Invites Sent**

---

## 1. Pre-Provisioning Engineering & Readiness Gate (Complete)

- [x] Branch `feature/phase-9-external-pilot` created cleanly from verified Phase 8 baseline (`9936e10`).
- [x] Cloud hosting cost comparison completed in USD and approximate INR (~₹660–₹1,185/mo depending on Bengaluru Droplet vs Hetzner CX23 + Vercel Hobby `₹0/mo`).
- [x] Production VPS infrastructure staged under [infra/](file:///G:/Anydesk/infra/docker-compose.yml): Docker Compose (`sara-signaling` + `coturn`), Caddy HTTPS/WSS TLS proxy, Coturn HMAC-SHA1 template (`turnserver.conf`), UFW firewall hardening (`setup-ufw-firewall.sh`), and automated SQLite hot-backup & disaster-restore scripts (`backup-sqlite.sh`, `restore-sqlite.sh`).
- [x] Privacy self-service export (`GET /api/v1/auth/export`) and password-verified account deletion (`DELETE /api/v1/auth/account`) implemented & automated-tested inside `signaling-server`.
- [x] Legal documents (`privacy-policy-draft.md`, `terms-of-use-draft.md`) preserved strictly in **Draft** status pending legal counsel review.
- [x] Real Windows Host ↔ Browser E2E, multi-browser compatibility (`Chrome`, `Edge`, `Firefox`), server-restart auto-reconnect, refresh teardown (`ReleaseAllInputs()`), and mid-session device revocation drills passed cleanly.
- [x] Release artifacts (`0.2.0-beta.1` and `0.2.0-rc.1`) preserved intact with verified SHA-256 checksums, `NotSigned` Authenticode audit, and `apksigner` v2 certificate verification.
- [x] Zero production npm vulnerabilities (`npm audit --omit=dev` = `0`) across `signaling-server`, `browser-client`, and `website`.

---

## 2. Explicit User / Operator Approvals Required Next

**Do NOT spend money, provision servers, sign binaries, or invite external users without approving each item below:**

| Approval Gate | Exact Action Unlocked Upon Approval | Estimated Cost (INR / USD) | Blocking Status |
| :--- | :--- | :--- | :--- |
| **1. VPS Hosting & Domain Budget** | Rent Linux VPS (`DigitalOcean blr1 $6/mo` or `Hetzner CX23 ~$6–$8/mo`) + register/point custom DNS subdomains (`signal.<domain>`, `turn.<domain>`, `app.<domain>`). Deploy `infra/` Docker + Caddy + UFW + cron backups. | `~₹660 – ₹1,185 / mo` (incl. ~18% GST + domain amortization) | **Awaiting Explicit Approval** |
| **2. Live WAN / Carrier NAT & Coturn Test Run** | Execute [wan-turn-validation-plan.md](file:///G:/Anydesk/docs/phase-9/wan-turn-validation-plan.md) (`WAN-01` through `WAN-06`) across Home Fiber, Phone Hotspot, Symmetric CGNAT / forced `turns:5349` relay, and ICE restart. | `$0` incremental (runs on approved VPS) | **Not Tested (Blocked by Gate 1)** |
| **3. Physical Android OEM Handset Testing** | Connect real Android phone(s) via ADB/sideload, verify [physical-android-validation-report.md](file:///G:/Anydesk/docs/phase-9/physical-android-validation-report.md) checklist across Wi-Fi & 4G/5G carrier data. | `$0` (requires access to physical phone) | **Not Tested (`0` physical phones attached)** |
| **4. Windows Commercial Code Signing** | Enroll Microsoft Azure Artifact Signing (`$9.99/mo`) or commercial OV/EV Cloud HSM cert, complete publisher identity verification, sign inner binaries + installer `.exe` with RFC 3161 timestamp. | `~₹940 / mo` (Azure) or `~₹14,000+ / yr` (OV/EV) | **Optional for small invite-only pilot (Mandatory before public download)** |
| **5. Legal Counsel Review & External Invite Minting** | Finalize [privacy-policy-draft.md](file:///G:/Anydesk/docs/phase-9/privacy-policy-draft.md) & [terms-of-use-draft.md](file:///G:/Anydesk/docs/phase-9/terms-of-use-draft.md) entity details, then generate first controlled `sara-beta-...` tester invites via operator CLI. | Legal review per operator | **Blocked until Gates 1–2 pass** |
