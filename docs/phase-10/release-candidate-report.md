# Sara (AnyRemote) — Phase 10 Release Candidate & Binary Integrity Report (`0.2.0-rc.1`)

**Phase:** 10 — Authorized Infrastructure Provisioning & Controlled External Pilot  
**Release Candidate Version Maintained:** **`0.2.0-rc.1`** (`0.2.0-rc.2` not issued — Windows Host, Android Client, Browser Client, and Website code unchanged; server-only operator endpoint `POST /api/v1/admin/users/:userId/revoke` added inside `signaling-server/`)  
**Distribution Status:** **Not Published / Not Distributed**

---

## 1. Fresh Phase 10 SHA-256 Checksum & Signature Verification

All checksums, byte counts, Authenticode checks, and APK v2 signature checks below were freshly executed during Phase 10:

| Artifact Path | Release Track | Bytes | Verified SHA-256 Digest | Signature Verification |
| :--- | :--- | :--- | :--- | :--- |
| [AnyRemote-Host-Setup-0.2.0-beta.1.exe](file:///G:/Anydesk/host-windows/dist/AnyRemote-Host-Setup-0.2.0-beta.1.exe) | Beta Baseline (`0.2.0-beta.1`) | `56,386,933` | `877addb9911a360db3293e95e9963e851f646bcd53f419011c0479f9199eb936` | Unsigned (`NotSigned`) |
| [AnyRemote-Host-Setup-0.2.0-rc.1.exe](file:///G:/Anydesk/host-windows/dist/AnyRemote-Host-Setup-0.2.0-rc.1.exe) | Current RC (`0.2.0-rc.1`) | `56,414,306` | `604c1cbed59f8a4fde27ca2792ccff69e7bdbd4d7a7a39de3efbe10d5ddb331a` | **`NotSigned`** (`Get-AuthenticodeSignature`) |
| [windows-release-manifest-0.2.0-rc.1.json](file:///G:/Anydesk/host-windows/dist/windows-release-manifest-0.2.0-rc.1.json) | RC Manifest (`windows-x64`) | `372` | Matches `.exe` SHA-256 | `"authenticodeSigned": false` |
| [AnyRemote-Android-0.2.0-beta.1+2.apk](file:///G:/Anydesk/mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-beta.1+2.apk) | Beta Baseline (`0.2.0-beta.1+2`) | `105,270,930` | `966630be0133646c4adca58841156816bb7f1ae2dfbec26121cd554a2ad027ee` | Signed (Release Keystore) |
| [AnyRemote-Android-0.2.0-rc.1+3.apk](file:///G:/Anydesk/mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-rc.1+3.apk) | Current RC (`0.2.0-rc.1+3`) | `105,270,926` | `3e6a849b9535d70bc26a3aa118195c76a306c29132e8e612e7b92815c15d82dd` | **`apksigner verify`: Scheme v2 = true** (Number of signers: `1`) |

---

## 2. Preservation & Gating Compliance

- All historical `0.2.0-beta.1` and `0.2.0-rc.1` binaries remain preserved bit-for-bit.
- Unsigned Windows installer and un-field-tested Android APK remain gated off public download surfaces (`website/` `/downloads` retains Coming Soon state).
