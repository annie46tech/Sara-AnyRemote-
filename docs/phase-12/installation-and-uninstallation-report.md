# Sara (AnyRemote) — Phase 12 Windows & Android Installation / Uninstallation Report

**Phase:** 12 — Local Pilot Execution & Release Candidate Stabilization  
**Windows Test Artifacts:** [AnyRemote-Host-Setup-0.2.0-rc.1.exe](file:///G:/Anydesk/host-windows/dist/AnyRemote-Host-Setup-0.2.0-rc.1.exe) -> [AnyRemote-Host-Setup-0.2.0-rc.2.exe](file:///G:/Anydesk/host-windows/dist/AnyRemote-Host-Setup-0.2.0-rc.2.exe)  
**Android Test Artifact:** [AnyRemote-Android-0.2.0-rc.2+4.apk](file:///G:/Anydesk/mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-rc.2+4.apk)

---

## 1. Executed Windows 11 Silent Install, Upgrade, Startup & Uninstall Test (`PASS`)

Executed directly on `Microsoft Windows 11 Home Single Language 10.0.26300 (64-bit)` using per-user Inno Setup packages (`PrivilegesRequired=lowest`, zero elevation prompts):

| Test Step | Command Executed | Observed Result |
| :--- | :--- | :--- |
| **1. Fresh Install (`0.2.0-rc.1`)** | `AnyRemote-Host-Setup-0.2.0-rc.1.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /TASKS=""` | **PASS** — Installed to `%LOCALAPPDATA%\Programs\AnyRemote\AnyRemote.TrayApp.exe`; Uninstall registry `DisplayVersion=0.2.0-rc.1`. |
| **2. In-Place Upgrade (`rc.1` -> `rc.2`)** | `AnyRemote-Host-Setup-0.2.0-rc.2.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /TASKS=""` | **PASS** — Cleanly upgraded existing installation; Uninstall registry updated to **`DisplayVersion=0.2.0-rc.2`**; Start Menu shortcut created (`StartMenu=True`). |
| **3. Installed Binary Cold Startup** | `Start-Process "$env:LOCALAPPDATA\Programs\AnyRemote\AnyRemote.TrayApp.exe"` (`4s` watch) | **PASS** — Tray application launched cleanly (`TrayAppPid=23644`, `RunningAfter4s=True`) with zero runtime dependency errors. |
| **4. Clean Uninstallation & User Data Policy** | `unins000.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART` | **PASS** — Removed application directory (`AppDirExistsAfterUninstall=False`), registry Uninstall entry (`RegKeyExistsAfterUninstall=False`), and Start Menu shortcuts (`StartMenuExistsAfterUninstall=False`), while **explicitly preserving `%LocalAppData%\AnyRemote` user identity, DPAPI trust store, and preferences (`UserDataPreserved=True`)**. |

### Installer Limitations Documented
- **Authenticode Status (`NotSigned`):** Downloading `AnyRemote-Host-Setup-0.2.0-rc.2.exe` over external browsers/email triggers Microsoft Defender SmartScreen ("Windows protected your PC") until commercial Authenticode signing is added. Testers must verify SHA-256 (`4b4442ed1afaef223af5f1b5a66d4e0837ba594fb03e740107752c60e622f2fd`) prior to execution.
- **Autostart Registry Task Tested via Script Inspection:** [AnyRemoteHost.iss](file:///G:/Anydesk/host-windows/installer/AnyRemoteHost.iss) configures `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` `"AnyRemote"` with `uninsdeletevalue` when the `autostart` task is selected (intentionally skipped via `/TASKS=""` during unattended verification so host startup entries remained clean).

---

## 2. Android APK Installation & Update Verification (`Blocked`)

- **APK Release Binary Verified Locally (`apksigner verify`):** `AnyRemote-Android-0.2.0-rc.2+4.apk` is signed with APK Signature Scheme v2 using the same release keystore (`CN=AnyRemote Mobile, OU=Engineering, O=AnyRemote, L=Bengaluru, ST=KA, C=IN`) as `0.2.0-rc.1+3`, preserving upgrade compatibility (`versionCode` `3 -> 4`).
- **Physical Handset Sideload & Update Run:** **Blocked / Not Tested** (`adb devices -l` reported `0` attached physical devices).
