# Sara (AnyRemote) — Phase 12 Release Candidate Stabilization Report (`0.2.0-rc.2`)

**Phase:** 12 — Local Pilot Execution & Release Candidate Stabilization  
**Release Candidate Decision:** **Maintain `0.2.0-rc.2` (`0.2.0-rc.3` NOT needed)** — All historical `0.2.0-beta.1`, `0.2.0-rc.1`, and `0.2.0-rc.2` binaries preserved untouched on disk.  
**Publication & Invite State:** **Zero binaries published publicly | Zero external tester invites distributed**

---

## 1. Freshly Verified Artifacts & SHA-256 Digests

| Artifact Path | Release Track | Bytes | Verified SHA-256 Digest | Signing State |
| :--- | :--- | :--- | :--- | :--- |
| [AnyRemote-Host-Setup-0.2.0-rc.1.exe](file:///G:/Anydesk/host-windows/dist/AnyRemote-Host-Setup-0.2.0-rc.1.exe) | RC1 (`0.2.0-rc.1`) | `56,414,306` | `604c1cbed59f8a4fde27ca2792ccff69e7bdbd4d7a7a39de3efbe10d5ddb331a` | `NotSigned` (Upgrade install base verified) |
| [AnyRemote-Host-Setup-0.2.0-rc.2.exe](file:///G:/Anydesk/host-windows/dist/AnyRemote-Host-Setup-0.2.0-rc.2.exe) | **Current RC2 (`0.2.0-rc.2`)** | `56,393,058` | `4b4442ed1afaef223af5f1b5a66d4e0837ba594fb03e740107752c60e622f2fd` | **`NotSigned`** (In-place upgrade, startup & uninstall verified) |
| [AnyRemote-Android-0.2.0-rc.1+3.apk](file:///G:/Anydesk/mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-rc.1+3.apk) | RC1 (`0.2.0-rc.1+3`) | `105,270,926` | `3e6a849b9535d70bc26a3aa118195c76a306c29132e8e612e7b92815c15d82dd` | Scheme v2 = `true` |
| [AnyRemote-Android-0.2.0-rc.2+4.apk](file:///G:/Anydesk/mobile-client/build/app/outputs/flutter-apk/AnyRemote-Android-0.2.0-rc.2+4.apk) | **Current RC2 (`0.2.0-rc.2+4`)** | `105,270,926` | `b813f2e86560d1c84fd0edd76f2cb8b51f97497e95b2ea4e2ba959232d59c4c4` | **Scheme v2 = `true`** (`Signers = 1`; physical phone validation pending) |

---

## 2. Stabilization Exit Summary

- Software components across Windows Host, Signaling Server, Browser Console, and Website passed every unit, E2E, security regression, and 31-second soak benchmark without uncovering any critical, high, or medium code defect.
- Remaining blockers before external/broad release are purely hardware/commercial-approval dependencies (`0` physical Android phones attached, `0` secondary LAN PCs, paid cloud VPS/TURN withheld under `₹0` policy, commercial Authenticode `NotSigned`, Draft legal counsel review).
