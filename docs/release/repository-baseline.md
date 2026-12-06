# AnyRemote — Git Repository Baseline Specification

**Baseline Target:** Clean local Git repository initialization for `g:\Anydesk\` (`Phase 2.5`)  
**Remote Policy:** Local baseline commit only — **no remote configured or pushed**.

## 1. Repository Structure Tracked in Baseline

| Directory | Purpose | Tracked Contents |
| --- | --- | --- |
| `host-windows/` | Windows 10/11 Remote Desktop Host | Solution (`AnyRemote.Host.sln`), `Directory.Build.props`, C# projects (`Core`, `Capture`, `Encoder`, `Input`, `Network`, `TrayApp`, `Tests`, `LiveVerify`), Inno Setup script (`installer/AnyRemoteHost.iss`, `Build-Release.ps1`) |
| `mobile-client/` | Flutter Android/iOS Client | Dart `lib/`, automated tests `test/`, `pubspec.yaml`, `pubspec.lock`, `CHANGELOG.md`, Android/iOS native project sources (excluding build/ephemeral/signing outputs) |
| `shared/` | Cross-platform protocol contract | `protocol/wire-format.md`, `protocol/test-vectors/wire-vectors.json` |
| `website/` | Official AnyRemote Platform Website | React/TypeScript `src/`, Tailwind/Vite configs, `public/` screenshots/headers/redirects, `.env.example`, `DEPLOYMENT.md`, `package.json`, `package-lock.json` |
| `docs/` | Architecture, Planning & Release Audits | `architecture.md`, `protocol-spec.md`, `progress-checklist.md`, `planning/*.md`, `release/*.md` |

## 2. Excluded Files & `.gitignore` Guarantees

Root `.gitignore` and `mobile-client/.gitignore` exclude all secrets, local environment properties, and generated binaries/caches:

- **Signing Keys & Secrets:** `*.pfx`, `*.p12`, `*.jks`, `*.keystore`, `*.pem`, `*.key`, `key.properties`, `local.properties`, `.env`, `.env.*` (with `!.env.example` allowed)
- **Compiled Installers & Packages:** `*.exe`, `*.msi`, `*.apk`, `*.aab`
- **.NET Artifacts:** `host-windows/**/bin/`, `host-windows/**/obj/`, `host-windows/publish/`, `host-windows/dist/`
- **Flutter/Android Artifacts:** `mobile-client/build/`, `mobile-client/android/build/`, `mobile-client/.dart_tool/`, `mobile-client/.flutter-plugins*`, `mobile-client/android/.gradle/`, `mobile-client/**/Flutter/ephemeral/`
- **Node/Vite Artifacts:** `website/node_modules/`, `website/dist/`, `*.tsbuildinfo`
