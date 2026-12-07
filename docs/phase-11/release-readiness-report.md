# Sara (AnyRemote) — Phase 11 Release Readiness & Artifacts Report (`0.2.0-rc.2`)

**Phase:** 11 — Zero-Cost Deployment & Connectivity Optimization  
**New Release Candidate Built:** **`0.2.0-rc.2`** (incorporates Phase 9–11 signaling/LAN/WebRTC/diagnostic updates while **preserving all historical `0.2.0-beta.1` and `0.2.0-rc.1` binaries intact**)  
**Publication Status:** **Offline / Local Artifacts Only (`0` binaries published, `0` invites sent)**

---

## 1. Preserved & Newly Built Artifact Inventory (Freshly Verified in Phase 11)

| Artifact Path | Track | Size (Bytes) | Verified SHA-256 Digest | Signature State |
| :--- | :--- | :--- | :--- | :--- |
| [AnyRemote-Host-Setup-0.2.0-beta.1.exe](file:///G:/Anydesk/host-windows/dist/AnyRemote-Host-Setup-0.2.0-beta.1.exe) | Beta (`0.2.0-beta.1`) | `56,386,933` | `877addb9911a360db3293e95e9963e851f646bcd53f419011c0479f9199eb936` | Unsigned (`NotSigned`) |
| [AnyRemote-Host-Setup-0.2.0-rc.1.exe](file:///G:/Anydesk/host-windows/dist/AnyRemote-Host-Setup-0.2.0-rc.1.exe) | RC1 (`0.2.0-rc.1`) | `56,414,306` | `604c1cbed59f8a4fde27ca2792ccff69e7bdbd4d7a7a39de3efbe10d5ddb331a` | Unsigned (`NotSigned`) |
| [AnyRemote-Host-Setup-0.2.0-rc.2.exe](file:///G:/Anydesk/host-windows/dist/AnyRemote-Host-Setup-0.2.0-rc.2.exe) | **RC2 (`0.2.0-rc.2`)** | `56,393,058` | `4b4442ed1afaef223af5f1b5a66d4e0837ba594fb03e740107752c60e622f2fd` | **Unsigned (`NotSigned`)** (`Get-AuthenticodeSignature`) |
| [windows-release-manifest-0.2.0-rc.2.json](file:///G:/Anydesk/host-windows/dist/windows-release-manifest-0.2.0-rc.2.json) | RC2 Manifest (`win-x64`) | `372` | Matches `.exe` SHA-256 | `"authenticodeSigned": false` |
| [AnyRemote-Android-0.2.0-beta.1+2.apk](file:///G:/Anydesk/mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-beta.1+2.apk) | Beta (`0.2.0-beta.1+2`) | `105,270,930` | `966630be0133646c4adca58841156816bb7f1ae2dfbec26121cd554a2ad027ee` | Signed (Release Keystore) |
| [AnyRemote-Android-0.2.0-rc.1+3.apk](file:///G:/Anydesk/mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-rc.1+3.apk) | RC1 (`0.2.0-rc.1+3`) | `105,270,926` | `3e6a849b9535d70bc26a3aa118195c76a306c29132e8e612e7b92815c15d82dd` | Signed (Scheme v2 = `true`) |
| [AnyRemote-Android-0.2.0-rc.2+4.apk](file:///G:/Anydesk/mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-rc.2+4.apk) | **RC2 (`0.2.0-rc.2+4`)** | `105,270,926` | `b813f2e86560d1c84fd0edd76f2cb8b51f97497e95b2ea4e2ba959232d59c4c4` | **Signed (`apksigner verify`: Scheme v2 = `true`, Signers = `1`)** |

---

## 2. Release Gating Criteria Summary

- **Website Public Downloads (`/downloads`):** Must stay Coming Soon (`No public CDN upload`).
- **Windows SmartScreen:** Expected warning until commercial Authenticode signing (~₹940/mo Azure Artifact Signing or OV/EV certificate) is approved later.
- **Physical Android OEM Field Test:** Required (`0` physical phones connected locally during Phase 11).
