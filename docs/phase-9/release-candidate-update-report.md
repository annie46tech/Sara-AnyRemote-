# Sara (AnyRemote) — Release Candidate Verification & Version Management Report (`0.2.0-rc.1`)

**Phase:** 9 — External Pilot Enablement & Production Infrastructure  
**Release Candidate Decision:** **Maintained `0.2.0-rc.1` (`0.2.0-rc.2` not issued)** — Windows Host, Android Client, Browser Console, and Website client source code remain unchanged from `0.2.0-rc.1`; all existing `0.2.0-beta.1` and `0.2.0-rc.1` artifacts preserved untouched.  
*(Scope Note: Phase 9 backend privacy self-service endpoints `GET /api/v1/auth/export` and `DELETE /api/v1/auth/account` + automated tests were added strictly inside `signaling-server/`, which is deployed server-side without changing wire protocols or client binaries.)*

---

## 1. Preserved Release Artifacts & Verified SHA-256 Checksums

All SHA-256 hashes, file sizes, Windows Authenticode state, and Android APK signatures below were freshly verified on disk during Phase 9:

| Artifact Path | Release Track | Size (Bytes) | Verified SHA-256 Digest | Signing Status |
| :--- | :--- | :--- | :--- | :--- |
| [AnyRemote-Host-Setup-0.2.0-beta.1.exe](file:///G:/Anydesk/host-windows/dist/AnyRemote-Host-Setup-0.2.0-beta.1.exe) | Phase 1 Baseline (`beta.1`) | `56,386,933` | `877addb9911a360db3293e95e9963e851f646bcd53f419011c0479f9199eb936` | Unsigned (`NotSigned`) |
| [AnyRemote-Host-Setup-0.2.0-rc.1.exe](file:///G:/Anydesk/host-windows/dist/AnyRemote-Host-Setup-0.2.0-rc.1.exe) | Current RC (`0.2.0-rc.1`) | `56,414,306` | `604c1cbed59f8a4fde27ca2792ccff69e7bdbd4d7a7a39de3efbe10d5ddb331a` | **Unsigned (`NotSigned`)** (`Get-AuthenticodeSignature`) |
| [windows-release-manifest-0.2.0-rc.1.json](file:///G:/Anydesk/host-windows/dist/windows-release-manifest-0.2.0-rc.1.json) | RC Manifest (`windows-x64`) | `372` | Matches `AnyRemote-Host-Setup-0.2.0-rc.1.exe` | `"authenticodeSigned": false` |
| [AnyRemote-Android-0.2.0-beta.1+2.apk](file:///G:/Anydesk/mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-beta.1+2.apk) | Phase 1 Baseline (`beta.1+2`) | `105,270,930` | `966630be0133646c4adca58841156816bb7f1ae2dfbec26121cd554a2ad027ee` | Signed (Release Keystore) |
| [AnyRemote-Android-0.2.0-rc.1+3.apk](file:///G:/Anydesk/mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-rc.1+3.apk) | Current RC (`0.2.0-rc.1+3`) | `105,270,926` | `3e6a849b9535d70bc26a3aa118195c76a306c29132e8e612e7b92815c15d82dd` | **Verified (`apksigner verify`: Scheme v2 = true, RSA 2048, cert SHA-256 `c531fa03...`)** |

---

## 2. Signing & Distribution Boundaries Preserved

- **Windows Host (`0.2.0-rc.1`):** Still reports `AuthenticodeStatus=NotSigned`. Public website buttons on `/downloads` remain in controlled Coming Soon / SHA-256-verified private-beta distribution state.
- **Android Client (`0.2.0-rc.1+3`):** Cryptographically signed with the private release keystore (`CN=AnyRemote Mobile, OU=Engineering, O=AnyRemote, L=Bengaluru, ST=KA, C=IN`), excluded from Git (`key.properties` / `.jks`), and verified locally with `apksigner`. Remains withheld from public distribution until physical OEM Android validation completes.
- **Website (`website/`) & Browser Console (`browser-client/`):** Built cleanly in production mode (`vite build`, zero npm production vulnerabilities across all Node projects) without modifying live public beta messaging.
