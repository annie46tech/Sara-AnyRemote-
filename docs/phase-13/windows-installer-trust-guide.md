# Sara (AnyRemote) — Windows Installer Trust, Safety & Verification Guide

**Phase:** 13 — Hardware Validation, Free Distribution & Release Readiness  
**Installer Artifact:** [AnyRemote-Host-Setup-0.2.0-rc.2.exe](file:///G:/Anydesk/host-windows/dist/AnyRemote-Host-Setup-0.2.0-rc.2.exe) (`56,393,058` bytes)  
**SHA-256 Digest:** `4b4442ed1afaef223af5f1b5a66d4e0837ba594fb03e740107752c60e622f2fd`  
**Authenticode Status:** **`NotSigned`** (*Explicitly disclosed as unsigned — zero fake certificates or spoofed reputation claims*)

---

## 1. Zero-Cost Installer Trust & Transparency Audit

| Property | Configuration Verified in [AnyRemoteHost.iss](file:///G:/Anydesk/host-windows/installer/AnyRemoteHost.iss) & Testing | Trust Impact |
| :--- | :--- | :--- |
| **Authenticode Signature** | **`NotSigned`** (`Get-AuthenticodeSignature` returns `NotSigned`) | Internet downloads trigger Windows Defender SmartScreen *"Unknown publisher"*; users verify SHA-256 before running. |
| **Publisher Display Metadata** | `AppName=AnyRemote Host`, `AppVersion=0.2.0-rc.2`, `AppPublisher=AnyRemote` | Consistent Apps & Features / Add-Remove Programs display name cleanly tracking RC versions (`0.2.0-rc.1` -> `0.2.0-rc.2`). |
| **Privilege Scope** | `PrivilegesRequired=lowest` (per-user `%LOCALAPPDATA%\Programs\AnyRemote`) | **Zero UAC admin elevation prompts required**, preventing system-wide modification during local testing. |
| **Startup Control** | Optional `autostart` task (`HKCU\...\Run` `"AnyRemote"`); deleted automatically on uninstall (`uninsdeletevalue`) | Opt-in only; disabled cleanly when unchecked or via Tray Preferences toggle. |
| **Uninstaller & Data Preservation** | Verified via silent uninstall test: removes `Programs\AnyRemote`, registry key & Start Menu icons; **preserves `%LocalAppData%\AnyRemote`** (user keys/trust links) | Zero orphan executables; never silently wipes user identity or trust store on upgrade/uninstall. |

---

## 2. User Checksum Verification & Antivirus Troubleshooting (Zero-Cost)

1. **Mandatory Pre-Install SHA-256 Verification:**
   ```powershell
   Get-FileHash .\AnyRemote-Host-Setup-0.2.0-rc.2.exe -Algorithm SHA256
   # Expected Hash:
   # 4B4442ED1AFAEF223AF5F1B5A66D4E0837BA594FB03E740107752C60E622F2FD
   ```
   If the hash does not match byte-for-byte, **delete the file immediately** and do not run it.
2. **Microsoft Defender SmartScreen Warning (`NotSigned` Binary):**
   - Only after confirming an exact SHA-256 match from an authorized operator channel, select **More info -> Run anyway**.
3. **Antivirus False Positives:**
   - Self-contained `.NET` + Inno Setup binaries utilizing Win32 `SendInput` and screen capture (`WGC`) occasionally trigger heuristic flags when unsigned.
   - **Recommended Remediation Without Cost:** Submit verified hashes cleanly to Microsoft Security Intelligence developer portal if distributing later, inspect locally using VirusTotal (hash lookup only before upload rules), and confirm reproducibility via open build steps in [Build-Release.ps1](file:///G:/Anydesk/host-windows/installer/Build-Release.ps1).
