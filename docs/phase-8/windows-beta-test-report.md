# Sara (AnyRemote) — Windows Host Beta Test Report (`0.2.0-rc.1`)

**Artifact:** `host-windows/dist/AnyRemote-Host-Setup-0.2.0-rc.1.exe` (`56,414,306` bytes, SHA-256 `604c1cbed59f8a4fde27ca2792ccff69e7bdbd4d7a7a39de3efbe10d5ddb331a`)  
**Authenticode Signing Status:** **`NotSigned`** (commercial code-signing certificate pending; Windows SmartScreen warning will display for downloaded builds until signed).

---

## 1. Windows Host Pilot Verification Matrix

| Scenario / Check | Classification | Verification Result |
| --- | --- | --- |
| **xUnit Suite (`AnyRemote.Tests`)** | Real Local Loopback + Hardware Capture/Encode | **PASS (`25/25`, `0` warnings)** — covers `SignalingClient`, HPKE RFC 9180, `DpapiTrustStore`, `PairingManager`, `ReplayProtector`, SAVPF WebRTC, DXGI monitor enum, AMD AMF/SW H.264 encoder. |
| **Installer Build & Checksum Integrity (`Build-Release.ps1` / `ISCC.exe`)** | Local Artifact Build | **PASS** — Self-contained `win-x64` bundle compiled cleanly; previous `0.2.0-beta.1` installer preserved untouched. |
| **Host Consent, Active Banner & Emergency Stop (`AnyRemote.TrayApp`)** | Code Audit (`App.xaml.cs`, `MainViewModel.cs`) | Verified `RequireSessionConfirmation = true`, `ShowActiveSessionBanner = true` (`PrivacyBannerWindow`), `ApprovalDialog`, Tray visual alerts, and `Emergency Disconnect All`. |
| **Pairing Approval & Screen Capture / H.264 Encode (`AnyRemote.LiveVerify`)** | **Real local hardware + real local service** | **PASS** — Pairs via Ed25519 + 6-digit SAS, streams live `1728x1080` and downscaled `1152x720` WGC desktop video via SIPSorcery DTLS-SRTP. |
| **Remote Input & `ReleaseAllInputs()` Safety (`--dry-run` injector)** | **Real local hardware + real local service** | **PASS** — Decodes binary `MouseAbs`, `MouseButton`, `MouseWheel`, `KeyEvent`; resets `ActiveKeys=0 ActiveButtons=None` on disconnect, blur, `pagehide`, and ICE restart. |
| **Signaling Reconnect Recovery & D3D11 Cleanup** | Code Verified + Real Local Cycles | `SignalingClient` jittered exponential backoff (`1s–30s`); `D3D11VideoConverter` fixed to dispose cached `ID3D11DeviceContext` cleanly + optimized Gen2 GC on teardown. |
| **Fresh Interactive Setup Install/Uninstall Run (`0.2.0-beta.1` parity)** | Audited in Phase 2.5 (`0.2.0-rc.1` compiled with identical `AnyRemoteHost.iss` + version bump) | `0.2.0-beta.1` fresh install/shortcuts/`HKCU\Run`/uninstall verified in Phase 2.5; `0.2.0-rc.1` setup UI execution pending interactive tester desktop run. |
