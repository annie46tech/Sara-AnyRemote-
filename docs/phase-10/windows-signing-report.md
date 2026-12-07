# Sara (AnyRemote) — Windows Authenticode Code Signing Report

**Phase:** 10 — Authorized Infrastructure Provisioning & Controlled External Pilot  
**Installer Artifact:** [AnyRemote-Host-Setup-0.2.0-rc.1.exe](file:///G:/Anydesk/host-windows/dist/AnyRemote-Host-Setup-0.2.0-rc.1.exe) (`56,414,306` bytes)  
**SHA-256 Digest:** `604c1cbed59f8a4fde27ca2792ccff69e7bdbd4d7a7a39de3efbe10d5ddb331a`  
**Commercial Signing Status:** **Blocked / Unsigned (`AuthenticodeStatus=NotSigned` — User declined commercial signing expenditure)**

---

## 1. Fresh Phase 10 Authenticode Audit

```powershell
> Get-AuthenticodeSignature 'g:\Anydesk\host-windows\dist\AnyRemote-Host-Setup-0.2.0-rc.1.exe'
AuthenticodeStatus=NotSigned
```

- Original unsigned `0.2.0-beta.1` and `0.2.0-rc.1` binaries are preserved intact with identical SHA-256 checksums.
- **No self-signed certificates were generated or attached** and no trusted signature is simulated or claimed.

---

## 2. Commercial Options Ready When Budget Approved

As evaluated in [windows-code-signing-comparison.md](file:///G:/Anydesk/docs/phase-9/windows-code-signing-comparison.md):
- **Azure Artifact Signing (Basic):** `$9.99/mo` (~₹940/mo pre-GST; cloud FIPS 140-2 Level 3 HSM; RFC 3161 timestamping).
- **Commercial OV / EV Cloud HSM Certificate:** `~$150–$650+/yr` (~₹14,000–₹62,000+/yr).
- Integration hooks in [Build-Release.ps1](file:///G:/Anydesk/host-windows/installer/Build-Release.ps1) (`ANYREMOTE_CODESIGN_PFX` / `ANYREMOTE_CODESIGN_THUMBPRINT` + `/tr` RFC 3161 timestamping of both inner `AnyRemote.TrayApp.exe` and final Inno Setup `.exe`) remain ready without modification.

---

## 3. Distribution Restriction

Because Microsoft Defender SmartScreen warns on unsigned internet-downloaded `.exe` packages, public downloads on `/downloads` MUST stay disabled in **Coming Soon / Authorized Local Beta SHA-256 Verification** mode until commercial Authenticode signing is executed.
