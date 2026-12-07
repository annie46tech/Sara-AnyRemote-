# Sara (AnyRemote) — Phase 13 Master Plan: Hardware Validation, Free Distribution & Release Readiness

**Branch:** `feature/phase-13-release-readiness` (from Phase 12 commit `b112736`)  
**Release Candidate Preserved:** **`0.2.0-rc.2`** (zero application code changes requiring `0.2.0-rc.3`; RC1 & RC2 artifacts preserved untouched)  
**Authorized Spend:** **`₹0 / $0.00`** — Zero paid certificates, domains, hosting, or hardware purchased; zero binaries uploaded; zero external invites sent; zero git pushes performed.

---

## 1. Phase 13 Deliverables Matrix

| Workstream | Objective | Phase 13 Status |
| :--- | :--- | :--- |
| **1. Repo & Release Audit** | Audited Phase 1–12 docs, verified RC1/RC2 SHA-256 digests & signatures, branched `feature/phase-13-release-readiness`. | **Complete** |
| **2. Physical Android Validation** | Checked `adb devices -l` (`0` physical phones connected). Prepared clear manual hardware validation guide without equating emulator results. | **Pending Hardware (`0` ADB Devices)** |
| **3. Multi-Device LAN Validation** | Audited available interfaces; local single-PC Wi-Fi LAN (`192.168.1.35`) verified cleanly (`Direct LAN (host)`), while second physical PC / Ethernet↔Wi-Fi tests remain **Pending Hardware**. | **Partially Tested** |
| **4. Free Distribution Strategy** | Evaluated GitHub Releases (`2 GiB`/asset cap), raw GitHub repo limits (`100 MiB` hard block), Vercel Hobby (`100 GB`/mo bandwidth, `10 GB` deployment storage), checksums, and release workflow cleanly in [free-distribution-comparison.md](file:///G:/Anydesk/docs/phase-13/free-distribution-comparison.md). Zero binaries published. | **Complete** |
| **5–6. Windows & Android Distribution Readiness** | Documented zero-cost Windows SmartScreen mitigation (`NotSigned` honesty, SHA-256 checks, AV triage) and Android signing/key-backup/upgrade compatibility (`com.anyremote.anyremote_mobile`, `versionCode 4`, keystores strictly out of Git). | **Complete** |
| **7. Security & Privacy Final Review** | Verified all auth, invite-only, revocation, GDPR export/delete, origin, host consent, and `ReleaseAllInputs()` controls; kept Privacy Policy & Terms marked **Draft**. | **Complete** |
| **8. Release Engineering Tooling** | Created repeatable offline verification & manifest generator [Verify-And-Stage-Release.ps1](file:///G:/Anydesk/scripts/Verify-And-Stage-Release.ps1) generating `dist-release/0.2.0-rc.2/SHA256SUMS-0.2.0-rc.2.txt` + `release-manifest-0.2.0-rc.2.json`. | **Complete (`PASS`)** |
| **9–11. End-User Guide, Tests & Docs** | Authored 12 docs in `docs/phase-13/`, ran full test/E2E/audit/install suites cleanly, committed locally. | **Complete** |
