# Sara (AnyRemote) — Windows Authenticode Code Signing Comparison & Preparation

**Phase:** 9 — External Pilot Enablement & Production Infrastructure  
**Current Artifact (`0.2.0-rc.1`):** `host-windows/dist/AnyRemote-Host-Setup-0.2.0-rc.1.exe` (`56,414,306` bytes)  
**SHA-256:** `604c1cbed59f8a4fde27ca2792ccff69e7bdbd4d7a7a39de3efbe10d5ddb331a`  
**Observed `Get-AuthenticodeSignature` Status:** **`NotSigned`** (*Preserved as unsigned RC; zero self-signed / fake publisher certs generated or claimed*)

---

## 1. Why Commercial Signing Matters Before Public Downloads

Without a trusted Microsoft-chained Authenticode signature (`signtool.exe sign` + RFC 3161 timestamping):
- Windows Defender SmartScreen displays **"Windows protected your PC — Microsoft Defender SmartScreen prevented an unrecognized app from starting"** on internet-downloaded `.exe` installers.
- Self-signed test certificates are **not** trusted by default Windows installations outside local developer trust stores and **must never** be presented as verified public releases.
- Public download buttons on `https://sara-anyremote-site.vercel.app/downloads` must therefore remain in **Coming Soon / Private Beta SHA-256 verification state** until a paid signing workflow is approved and applied cleanly in CI.

---

## 2. Commercial Windows Signing Options (USD & Approximate INR)

> **Exchange Basis:** Reference **~₹93–₹95 / USD** before applicable Indian GST (~18%) and card FX charges.

| Signing Path | Custody & Hardware Requirement | Identity Validation Requirement | Est. Cost (USD) | Est. Cost (INR, pre-GST) | SmartScreen & CI Automation Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Microsoft Azure Artifact Signing (Trusted Signing)** *(Recommended)* | Microsoft-managed **FIPS 140-2 Level 3 cloud HSM** (no USB hardware dongle; ephemeral certs rotated automatically) | **Organization (OV)** or **Individual** identity verification inside supported countries/regions via Azure Portal | **`$9.99 / mo`** Basic tier (includes **5,000 signatures/mo**; `$0.005`/additional signature) | **~₹940 / mo** (~₹11,280/yr) | Native `signtool` / `TrustedSigning` Azure CLI / GitHub Actions Action support + integrated RFC 3161 timestamping. Builds publisher reputation quickly across releases. **No EV / kernel-driver signing** (user-mode `.exe`/`.msi` supported — ideal for AnyRemote). |
| **Commercial OV Certificate** *(Sectigo / DigiCert / SSL.com eSigner)* | Mandatory **FIPS 140-2/140-3 USB token** (e.g. SafeNet/YubiKey FIPS) OR **cloud HSM add-on** (since June 2023 CA/B Forum rules forbid shipping exportable `.pfx`) | Organization registration documents + callback phone verification (OR validated Individual identity where offered) | **`~$150 – $300 / yr`** (+ cloud HSM / token shipping fee) | **~₹14,000 – ₹28,500 / yr** | Full Authenticode + RFC 3161 timestamping via `signtool.exe`. Requires SmartScreen reputation downloads before warning clears. |
| **Commercial EV Certificate** *(DigiCert / Sectigo / GlobalSign)* | Mandatory **hardware USB token or paid Cloud HSM** | Strict extended organization vetting (corporate filings, legal opinion / auditor checks in some jurisdictions) | **`~$300 – $650+ / yr`** | **~₹28,500 – ₹62,000+ / yr** | **Important 2024+ Change:** Microsoft updated Defender SmartScreen so **new EV certificates no longer automatically skip SmartScreen reputation checks**. Reputation must still accumulate per publisher/binary across downloads. |

---

## 3. Existing CI / Installer Signing Integration Readiness

Review of [host-windows/installer/Build-Release.ps1](file:///G:/Anydesk/host-windows/installer/Build-Release.ps1) confirms signing hooks and metadata integrity are ready:
1. Build produces Inno Setup `AnyRemote-Host-Setup-<version>.exe` AND `windows-release-manifest-<version>.json` **after** optional signing (`signtool` / Azure Trusted Signing).
2. **Crucial signing order:** Both **tray/helper executables inside `publish/win-x64/`** (`AnyRemote.TrayApp.exe`, main host DLL/EXE wrappers if native) AND the final **Inno Setup installer `.exe`** should be signed *before* computing final release `sha256` and updating `authenticodeSigned: true`.
3. **Mandatory RFC 3161 Timestamping:** Always include `/tr http://timestamp.acs.microsoft.com /td SHA256 /fd SHA256` (or CA's RFC 3161 endpoint) so signatures remain valid after certificate expiration.
4. **Private Key Protection:** Never store PFX files, Azure service principal secrets, or HSM tokens in Git. Inject Azure OIDC / Key Vault / eSigner credentials strictly via ephemeral CI secrets (`GitHub Actions OIDC` or local HSM session).

---

## 4. Operator Recommendation

1. **Before Broad Public Downloads:** Enroll **Azure Artifact Signing ($9.99/mo, ~₹940/mo pre-GST)** (or an OV Cloud HSM plan if Azure regional eligibility requires an Indian/global CA fallback), verify publisher identity, sign both inner host binaries and `AnyRemote-Host-Setup-*.exe` with SHA-256 + RFC 3161 timestamp, and inspect output with `signtool verify /pa /all`.
2. **During Invite-Only External Pilot:** Keep [AnyRemote-Host-Setup-0.2.0-rc.1.exe](file:///G:/Anydesk/host-windows/dist/AnyRemote-Host-Setup-0.2.0-rc.1.exe) as `NotSigned`, share installers strictly out-of-band with invited testers alongside its exact SHA-256 (`604c1cbed59f8a4fde27ca2792ccff69e7bdbd4d7a7a39de3efbe10d5ddb331a`), and instruct testers to confirm hash match prior to SmartScreen *Run anyway*.
