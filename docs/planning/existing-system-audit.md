# AnyRemote — Existing System Architecture Audit

**Audit Date:** 2026-12-07  
**Repository Root:** `g:\Anydesk`  
**Audit Scope:** Full read-only inspection of `docs/`, `host-windows/`, `mobile-client/`, and `shared/`.

---

## 1. Ground-Truth Repository Inventory

| Component | Directory | Language / Runtime | Current Status |
| :--- | :--- | :--- | :--- |
| Windows Desktop Host | `host-windows/` | C# / `.NET 10` (`net10.0-windows10.0.22621.0`) / WPF | **Implemented & Tested** (`22/22` unit/integration tests pass; `AnyRemote.LiveVerify` verified WGC + AMD AMF H.264 + SIPSorcery + `Win32InputInjector`) |
| Mobile Remote Client | `mobile-client/` | Flutter `3.50.2` / Dart `3.14.2` | **Implemented & Emulator-Verified** (`flutter analyze` 0 issues, `9/9` tests pass, Debug & Release APKs built; physical Android phone test still pending) |
| Shared Binary Protocol | `shared/protocol/` | Binary specification + canonical JSON test vectors | **Implemented & Cross-Verified** (`WireCodec` in C# and Dart both pass identical hex vectors) |
| Architecture Docs | `docs/` | Markdown | **Present** (`architecture.md`, `protocol-spec.md`, `progress-checklist.md`) |
| Remote Signaling Server & TURN | *(Not present on disk)* | Planned: Node.js 22 / TypeScript / Fastify / SQLite→PostgreSQL / `coturn` | **Critical Audit Finding:** No `signaling-server/` source code exists in `g:\Anydesk` yet. Only the client-side WebSocket consumer (`SignalingClient.cs`) and LAN broker (`LanSignalingServer.cs`) exist. |

---

## 2. Detailed Module Audit

### 2.1 Windows Host (`host-windows/`)

- **Solution Layout:** `AnyRemote.Host.sln`, `Directory.Build.props` (`net10.0-windows10.0.22621.0`, `SupportedOSPlatformVersion 10.0.19041.0`, `AllowUnsafeBlocks=true`).
- **`AnyRemote.Core` (`BouncyCastle.Cryptography 2.*`, `System.Security.Cryptography.ProtectedData 10.*`):**
  - `Identity/DeviceIdentity.cs`: RFC 8032 Ed25519 keypair + X25519 keypair. Derives `PC-XXXX-XXXX` via Crockford Base32 (`0123456789ABCDEFGHJKMNPQRSTVWXYZ`) over first 5 bytes of `SHA-256(Ed25519PublicKey)`.
  - `Identity/HpkeEnvelope.cs`: Standardized RFC 9180 HPKE Base Mode (`KEM=0x0020`, `KDF=0x0001`, `AEAD=0x0003`), wire layout `[32B enc][ct][16B tag]`, info `"anyremote-signaling-v1"`. Verified against IETF RFC 9180 Appendix A.2 vector.
  - `Security/DpapiTrustStore.cs`: User-scoped Windows DPAPI persistence of host identity + `TrustedDevice` records (`allowClipboard`, `requireApprovalPerSession`, `isRevoked`).
  - `Security/PairingManager.cs`: 120-second single-use pairing offers generating `anyremote://pair?v=1&hid=...&hname=...&hpub=...&hxpub=...&code=...&mcode=...&exp=...&ctrl=...&sig=...` URIs + 6-digit manual fallback codes + deterministic 6-digit SAS (`SHA-256("anyremote-sas-v1" || hpub || cpub || secret)`).
  - `Security/ReplayProtector.cs`: Rejects duplicates and timestamps outside `±60s`.
  - `Protocol/WireCodec.cs` & `WireMessages.cs`: Canonical Little-Endian binary frames (`0x01`–`0x08`).
  - `Adaptive/AbrController.cs`: AIMD ladder (`540p`, `720p`, `1080p`, `1440p`, `2160p`), `1080p @ 60 FPS` default.
  - `Diagnostics/DiagnosticsLogger.cs`: 500-entry ring buffer + rotating file sink under `%LOCALAPPDATA%\AnyRemote\logs\`.
- **`AnyRemote.Capture`:**
  - `WgcScreenCapturer.cs` (primary `Windows.Graphics.Capture`) with `DxgiDuplicationCapturer.cs` fallback and `D3D11VideoConverter.cs` (`BGRA8 -> NV12`).
- **`AnyRemote.Encoder`:**
  - `EncoderDiscovery.cs` + `HardwareVideoEncoder.cs`: Priority order `NVIDIA NVENC` -> `AMD AMF` (empirically verified `AMDh264Encoder` on AMD Radeon 680M) -> `Intel QSV` -> `Microsoft DX12 AVC` -> `Software H.264 MFT`. Configures `AVLowLatencyMode = true`, `0` B-frames, H.264 Constrained Baseline (`42e02a` / `42e01f` / `64002a`).
- **`AnyRemote.Input`:**
  - `Win32InputInjector.cs`: Win32 `SendInput` with virtual-desktop scaling (`0..65535`), hardware scan codes, Unicode text (`KEYEVENTF_UNICODE`), `ReleaseAllInputs()` stuck-key guard, and UIPI failure logging (`Win32Error=5` when foreground window is elevated).
- **`AnyRemote.Network` (`SIPSorcery 10.*`):**
  - `RemoteDesktopSession.cs`: `RTCPeerConnection` WebRTC **Answerer** responding to client `UDP/TLS/RTP/SAVPF` Offers; verifies remote DTLS `sha-256` fingerprint; accepts `"control"` (ordered) & `"mouse-move"` (unordered `maxRetransmits=0`) DataChannels; conducts 24-byte nonce Ed25519 `session_challenge`/`session_auth`; transmits video + binary `TelemetryMessage` (`0x08`); supports `AcceptIceRestartOfferAsync`.
  - `HostSessionCoordinator.cs`: Orchestrates signaling, DPAPI trust store, pairing approvals, replay protection, and active session lifecycle.
  - `SignalingClient.cs`: Outbound WebSocket client (`wss://`) with jittered exponential backoff (`1s`..`30s`) and Ed25519 challenge-response (`register` -> `auth_challenge` -> `auth_response` -> `auth_ok`).
  - `LanSignalingServer.cs`: Local Wi-Fi WebSocket broker (TCP port `47832`) enforcing Ed25519 auth before forwarding session/ICE envelopes.
  - `MdnsAdvertiser.cs`: UDP `224.0.0.251:5353` `_anyremote._tcp.local` responder advertising TXT `id=`, `name=`, `ws=47832`, filtering out VPN/VM virtual adapters (`Tailscale`, `Hyper-V`, `vEthernet`, `WSL`, etc.).
- **`AnyRemote.TrayApp` (`CommunityToolkit.Mvvm 8.*`, `H.NotifyIcon.Wpf 2.*`, `QRCoder 1.*`):**
  - Fluent Dark/Light WPF dashboard, QR/SAS approval dialogs, tray status icon, privacy banner, emergency kill switch.

### 2.2 Mobile Client (`mobile-client/`)

- **Flutter Dependencies (`pubspec.yaml`):** `flutter_webrtc ^1.7.0`, `flutter_riverpod ^3.5.0`, `go_router ^18.1.5`, `cryptography ^2.9.0`, `flutter_secure_storage ^11.2.0`, `mobile_scanner ^7.5.0`, `web_socket_channel ^3.0.3`, `wakelock_plus ^1.8.2`, `material_ui ^1.1.0`.
- **Reusable Cryptography & Protocol:** Complete Dart parity (`hpke_envelope.dart`, `device_identity.dart`, `wire_codec.dart`, `pairing_uri.dart`, `signaling_messages.dart`, `windows_key_map.dart`), persistent Android Keystore storage via `flutter_secure_storage`, mDNS multicast browser (`mdns_discovery.dart` + Android `WifiManager.MulticastLock` channel), and `LanSignalingClient`.
- **Android Manifest & Artifacts:** `usesCleartextTraffic="true"` currently enabled for LAN `ws://<ip>:47832/ws` signaling; Release APK (`100.4 MB`) and Debug APK built cleanly; iOS (`ios/Runner/Info.plist`) permissions configured but untested on macOS/iOS hardware.

---

## 3. Existing Cryptographic & Signaling Contracts (Must Preserve)

1. **Device Identity:** Ed25519 + X25519 per device; IDs formatted `PC-XXXX-XXXX`, `MOB-XXXX-XXXX` (extendable to `WEB-XXXX-XXXX` for browser sessions).
2. **Relay-Blind Signaling:** All SDPs and ICE candidates (`session_offer`, `session_answer`, `ice_candidate`, `ice_restart`) are HPKE-sealed (`info = "anyremote-signaling-v1"`, `aad = UTF8(sessionId)`) and outer-signed with Ed25519 (`<prefix>|sessionId|fromDeviceId|sealedPayload|timestampUnix`). Any cloud signaling server routes these **blindly** without inspecting SDPs or ICE candidates.
3. **WebSocket Envelope Schema (`SignalingMessages.cs`):**
   `{ type, from, to, sessionId, nonce, signature, sealedPayload, payload, iceServers, timestamp }`
4. **Role Inversion (`SAVPF` Offerer Model):** Clients (Mobile / Browser) **always create DataChannels first and act as SDP Offerer**, while Windows Host (`SIPSorcery`) acts as **SDP Answerer**.
5. **Dual-Channel Input & Telemetry Split:**
   - `"control"` (SCTP reliable, ordered): JSON session auth (`session_challenge`/`session_auth`/`session_ready`), `quality_request`, `request_keyframe`, `clipboard_sync`, `MouseButton`, `MouseWheel`, `KeyEvent`, `UnicodeText`, and host→client `TelemetryMessage` (`0x08`).
   - `"mouse-move"` (SCTP unreliable, unordered `maxRetransmits: 0`): high-rate `MouseAbs` (`0x01`) / `MouseRel` (`0x02`) with 32-bit sequence dropping stale packets.

---

## 4. Reusable Components vs. Technical Gaps

### Directly Reusable As-Is
- Shared binary wire protocol `v1` (`0x01`–`0x08`) + test vectors (`shared/protocol/`).
- Ed25519 + RFC 9180 HPKE cryptographic envelope schema and `ReplayProtector`.
- `SignalingClient.cs` WebSocket client in `AnyRemote.Network` (already speaks `register`, `auth_challenge`, `auth_response`, `auth_ok`, and carries `IceServerDescriptor[]` in `SignalingEnvelope`!).
- Windows capture/encode/input pipeline & Android client UI/WebRTC core.

### Identified Gaps & Limitations to Address in Expansion
1. **Missing Remote Backend (`signaling-server/`):** Must be built from scratch with Node.js 22 + Fastify + TypeScript + PostgreSQL + Redis + `coturn` (no SQLite legacy code exists to migrate, simplifying clean greenfield PostgreSQL design).
2. **Host Signaling URL Guard:** `HostSessionCoordinator.cs` line 104 currently skips starting `_signaling` when `SignalingServerUrl` contains `".local"` (default `wss://signal.anyremote.local:8443/ws`), intended only as a placeholder. Real WAN connectivity requires updating Host settings/UI cleanly when a real `wss://` endpoint is enrolled (after security sign-off).
3. **Host Web Registration / Account Linking:** `DpapiTrustStore` currently stores peer devices offline after QR/manual pairing. Supporting user accounts + Browser Remote Desktop cleanly requires an optional **Host Account Claim / Enrollment** workflow (keeping local zero-account LAN mode working!).
4. **Windows Distribution Artifact Missing:** `AnyRemote.TrayApp` compiles raw binaries (`bin/`), not a signed `.msi` or `.exe` installer yet; Downloads page must only publish verified signed installers/APKs.
5. **Browser Keyboard & UIPI Constraints:** Browsers restrict intercepting OS hotkeys (`Alt+Tab`, `Win`, `Ctrl+W`) unless running in Fullscreen with Keyboard Lock API (`navigator.keyboard.lock`); Windows non-elevated host still cannot control UAC/Admin windows.
6. **Physical Android Device Validation Pending:** Emulator testing reached `38 FPS` (`c2.goldfish.h264.decoder`); physical phone hardware decoding, camera QR pairing, and mDNS over real Wi-Fi remain pending before listing Android release artifacts as public beta ready.
