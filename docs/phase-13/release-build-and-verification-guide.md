# Sara (AnyRemote) — Reproducible Release Build & Verification Guide

**Phase:** 13 — Hardware Validation, Free Distribution & Release Readiness  
**Verification Script Created:** [scripts/Verify-And-Stage-Release.ps1](file:///G:/Anydesk/scripts/Verify-And-Stage-Release.ps1)

---

## 1. Repeatable Component Build & Verification Commands

### Step A — Verify & Stage Existing Artifacts (Non-Destructive)
```powershell
.\scripts\Verify-And-Stage-Release.ps1 -Version "0.2.0-rc.2" -AndroidBuildNumber 4
```
Verified output files emitted inside gitignored `dist-release/0.2.0-rc.2/`:
- `SHA256SUMS-0.2.0-rc.2.txt`
- `release-manifest-0.2.0-rc.2.json`

### Step B — Full End-to-End Clean Rebuild Command (When Creating a New RC Version)
> Pass a new unique `-Version` (e.g., `0.2.0-rc.3`) + updated `mobile-client/pubspec.yaml` version/buildNumber so prior `0.2.0-rc.1` and `0.2.0-rc.2` binaries are **never overwritten**:

```powershell
.\scripts\Verify-And-Stage-Release.ps1 -Version "0.2.0-rc.3" -AndroidBuildNumber 5 -RebuildApps
```

Per-component individual commands:
1. **Windows Host Installer:** `host-windows\installer\Build-Release.ps1 -Version "0.2.0-rc.2"` (runs `dotnet test`, `dotnet publish -c Release -r win-x64 --self-contained true`, compiles Inno Setup `.exe` + `.json` manifest).
2. **Android Signed Release APK:** `cd mobile-client && flutter test && flutter build apk --release` (requires unversioned `android/key.properties` or `ANYREMOTE_KEYSTORE_*`).
3. **Signaling Server:** `cd signaling-server && npm run typecheck && npm test && npm run build`.
4. **Browser Console:** `cd browser-client && npm run typecheck && npm test && npm run build`.
5. **Website:** `cd website && npm run typecheck && npm test && npm run build`.
