# Sara (AnyRemote) — Phase 9 Master Plan: External Pilot Enablement & Production Infrastructure

**Branch:** `feature/phase-9-external-pilot` (branched cleanly from verified Phase 8 commit `9936e10`)  
**Release Candidate Track:** `0.2.0-rc.1` (preserved cleanly across binaries)  
**Scope & Authorization Boundaries:** Infrastructure templates, budget analysis, privacy self-service endpoints, and reliability verification authorized; **zero paid provisioning, domain/certificate purchase, public release, or external invite distribution performed**.

---

## 1. Phase 9 Workstreams & Completion Mapping

| # | Workstream | Primary Deliverable(s) | Status |
| :--- | :--- | :--- | :--- |
| **1** | **Repository & Hardware Audit** | Verified git status, Phase 8 commit `9936e10`, `0.2.0-rc.1`/`beta.1` manifests, `adb devices -l` (`0` phones), branched `feature/phase-9-external-pilot`. | **Complete** |
| **2** | **Cloud Hosting Cost & Infra Templates** | [cloud-hosting-cost-comparison.md](file:///G:/Anydesk/docs/phase-9/cloud-hosting-cost-comparison.md), [production-infrastructure-architecture.md](file:///G:/Anydesk/docs/phase-9/production-infrastructure-architecture.md), [setup-ufw-firewall.sh](file:///G:/Anydesk/infra/scripts/setup-ufw-firewall.sh), [restore-sqlite.sh](file:///G:/Anydesk/infra/scripts/restore-sqlite.sh). | **Complete** *(Awaiting budget approval)* |
| **3** | **Real WAN & TURN Validation Plan** | [wan-turn-validation-plan.md](file:///G:/Anydesk/docs/phase-9/wan-turn-validation-plan.md) (`WAN-01`..`WAN-06` diagnostic checklist). | **Complete** *(Live WAN `Not Tested` pending VPS)* |
| **4** | **Physical Android Readiness Audit** | [physical-android-validation-report.md](file:///G:/Anydesk/docs/phase-9/physical-android-validation-report.md) (`apksigner` v2 verified, `flutter analyze`/`test` passed, physical OEM checklist staged). | **Complete** *(Physical OEM `Not Tested`)* |
| **5** | **Windows Authenticode Code Signing Comparison** | [windows-code-signing-comparison.md](file:///G:/Anydesk/docs/phase-9/windows-code-signing-comparison.md) (Azure Artifact Signing vs OV/EV USD & INR comparison; RFC 3161 & `Build-Release.ps1` prep). | **Complete** *(No cert purchased; RC `NotSigned` preserved)* |
| **6** | **Invite-Only Beta Operations Guide** | [beta-operator-guide.md](file:///G:/Anydesk/docs/phase-9/beta-operator-guide.md) (secret rotation, invite lifecycle, abuse cutoff, SQLite backup/restore). | **Complete** *(Zero invites minted for externals)* |
| **7** | **Privacy & Legal Readiness + Self-Service APIs** | [privacy-and-legal-readiness.md](file:///G:/Anydesk/docs/phase-9/privacy-and-legal-readiness.md) + implemented `GET /api/v1/auth/export` & `DELETE /api/v1/auth/account` in `signaling-server` + retained *Draft* legal docs. | **Complete** *(Pending legal counsel review)* |
| **8** | **Reliability & Failure Recovery Verification** | [reliability-and-recovery-report.md](file:///G:/Anydesk/docs/phase-9/reliability-and-recovery-report.md) + [reliability_drill.mjs](file:///G:/Anydesk/browser-client/e2e/reliability_drill.mjs) + Phase 9 vitest cases. | **Complete** |
| **9** | **RC Maintenance & Final Checklist** | [release-candidate-update-report.md](file:///G:/Anydesk/docs/phase-9/release-candidate-update-report.md), [external-pilot-approval-checklist.md](file:///G:/Anydesk/docs/phase-9/external-pilot-approval-checklist.md), [phase-9-completion-report.md](file:///G:/Anydesk/docs/phase-9/phase-9-completion-report.md). | **Complete** |
