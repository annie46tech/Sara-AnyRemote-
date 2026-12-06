# AnyRemote — System Architecture Reference (Phase 1.1)

Aligned with the approved **Phase 1.1 Technical Architecture Audit & Revision**.

## Modules (`host-windows/`)

- **`AnyRemote.Core`**
  - `Identity/DeviceIdentity.cs` & `Identity/HpkeEnvelope.cs` — RFC 8032 Ed25519 signing/verification, Crockford Base32 `PC-XXXX-XXXX` / `MOB-XXXX-XXXX` IDs, and RFC 9180 HPKE Base Mode (`DHKEM(X25519, HKDF-SHA256)`, `ChaCha20Poly1305`) for forward-secret signaling envelopes.
  - `Security/DpapiTrustStore.cs`, `PairingManager.cs`, & `ReplayProtector.cs` — Windows DPAPI (`CurrentUser`) encrypted trust storage, 120s single-use QR/manual pairing with 6-digit SAS approval, and `±60s` timestamp + nonce replay rejection.
  - `Protocol/WireCodec.cs` & `Adaptive/AbrController.cs` — Canonical Little-Endian dual-channel binary protocol (`v1`) and AIMD bitrate/resolution ladder (`1080p @ 60 FPS` v1 baseline; `1440p`/`4K` optional).
  - `Diagnostics/DiagnosticsLogger.cs` — Thread-safe structured logger (500-entry ring buffer + rotating `%LOCALAPPDATA%\AnyRemote\logs\anyremote-host.log`) across `Connection`, `Capture`, `Encoder`, `Input`, and `Security`.
- **`AnyRemote.Capture`**
  - `WgcScreenCapturer.cs` (primary) + `DxgiDuplicationCapturer.cs` (`IDXGIOutputDuplication` fallback with owned GPU texture copy before `ReleaseFrame()`).
  - `D3D11VideoConverter.cs` — Direct3D 11 `ID3D11VideoProcessor` GPU `BGRA8 -> NV12` conversion & scaling with automatic on-GPU `BindFlags.None` copy fallback when input textures carry incompatible bind flags.
- **`AnyRemote.Encoder`**
  - `EncoderDiscovery.cs` & `HardwareVideoEncoder.cs` — Explicit fallback hierarchy: `NVIDIA NVENC` -> `AMD AMF` (verified on `AMD Radeon 680M`) -> `Intel QSV` -> `Microsoft DX12 AVC` -> `Software H.264 MFT` (`D3D11Aware=0` CPU NV12 staging). Probing `TransformAsync` on the activated `IMFTransform` and configuring H.264 Constrained Baseline Level 4.2 (`0` B-frames).
- **`AnyRemote.Input`**
  - `Win32InputInjector.cs` — Thread-safe Win32 `SendInput` (absolute/relative mouse, buttons, wheel, scan codes, Unicode) with `Sent/Error` UIPI diagnostics logging and `ReleaseAllInputs()` Stuck-Key Safety Guard.
  - *Windows Security Limitation:* Standard user-mode `SendInput` cannot control elevated Admin windows (UIPI) or the Windows Secure Desktop (`Winlogon` UAC / lock screen / `Ctrl+Alt+Del`).
- **`AnyRemote.Network`**
  - `RemoteDesktopSession.cs` & `HostSessionCoordinator.cs` — `SIPSorcery 10.0.21` WebRTC peer acting as **Answerer** to Mobile-initiated `UDP/TLS/RTP/SAVPF` Offers (with `H264/90000` `profile-level-id=42e02a` / `42e01f` / `64002a`), RFC 8122 DTLS fingerprint verification, dual SCTP DataChannels (`control` + unordered `mouse-move`), DataChannel Ed25519 challenge-response, RTCP PLI/RR handling, ICE Restart Offer/Answer, and 5s input activity watchdog.
  - `SignalingClient.cs` & `MdnsAdvertiser.cs` — Outbound-only `wss://` signaling client + LAN `_anyremote._tcp.local` advertisement (zero open unauthenticated control ports).
- **`AnyRemote.TrayApp`**
  - WPF System Tray (`H.NotifyIcon.Wpf`), Dark/Light Fluent Dashboard defaulting to `1080p @ 60 FPS H.264`, QR pairing & SAS modal, active-session floating privacy indicator, Emergency Kill Switch, and diagnostics log export.
