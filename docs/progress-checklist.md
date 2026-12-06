# AnyRemote — Development Progress Checklist (Phase 1.1 Priority Order)

## Phase 1 & 1.1 — Architecture & Technical Audit
- [x] Evaluate technology stack & audit local toolchain capabilities
- [x] Conduct Phase 1.1 Technical Architecture Audit (WebRTC `SAVPF` flow, empirical AMD AMF verification, RFC 9180 HPKE, UIPI/UAC boundaries, `1080p60` H.264 baseline)

## Milestone 1 — Windows Host (`host-windows/`)
- [x] Initialize `.NET 10` solution (`Core`, `Capture`, `Encoder`, `Input`, `Network`, `TrayApp`, `Tests`)
- [x] Implement RFC 8032 Ed25519 identity, RFC 9180 HPKE sealed envelopes, Windows DPAPI trust store, `ReplayProtector`, & `DiagnosticsLogger`
- [x] Implement WGC + DXGI Desktop Duplication fallback & D3D11 `VideoProcessor` `BGRA8 -> NV12` conversion
- [x] Implement Media Foundation H.264 encoder hierarchy (`AMD AMF` verified, `NVIDIA NVENC`, `Intel QSV`, `Microsoft DX12`, `Software MFT` fallback)
- [x] Implement Win32 `SendInput` + Stuck-Key Safety Guard + UIPI failure diagnostics + 5s watchdog
- [x] Implement `SIPSorcery` `SAVPF` Answerer flow, DTLS fingerprint verification, dual DataChannels, ICE restart handler, & mDNS advertiser
- [x] Build WPF System Tray UI aligned to `1080p @ 60 FPS H.264` defaults with diagnostics log export
- [x] Verify Windows Host live desktop capture -> H.264 HW encode -> WebRTC RTP transmission + bidirectional DataChannels milestone

## Milestone 2 — Android Mobile Client (`mobile-client/`)
- [x] Initialize Flutter project (`android/`, `ios/`, dark/light themes, Riverpod, `flutter_secure_storage`)
- [x] Implement Ed25519/HPKE identity in Android Keystore, mDNS Wi-Fi discovery, LAN WebSocket client, & QR/6-digit manual pairing UI
- [x] Build Home, Connection Preview, & Fullscreen Remote Control screens (`flutter_webrtc` `SAVPF` Offerer, touch/trackpad/keyboard/shortcuts)

## Milestone 3 — Local Wi-Fi Streaming (Interoperability Gate)
- [ ] Verify live Windows `SIPSorcery` <-> Android `flutter_webrtc` `1080p60` H.264 streaming over LAN (emulator interop verified; awaiting physical Android phone on same Wi-Fi)

## Milestone 4 — Mouse & Keyboard Control
- [ ] Verify Touch, Trackpad, Pinch-Zoom coordinate math, Virtual Keyboard, Shortcuts, & Bluetooth HID on physical Android phone (emulator + unit tests verified; awaiting physical Android phone on same Wi-Fi)

## Milestone 5 — Remote Connectivity
- [ ] Deploy Node.js 22 WSS signaling server + `coturn` (`UDP 3478` + `TLS 443`) & verify 4G/5G roaming

## Milestone 6 — Security Hardening
- [ ] End-to-end unauthorized peer rejection, replay attack rejection, DTLS mismatch rejection, & live revocation tests

## Milestone 7 — Performance Optimization
- [ ] Execute Section 8 `1080p60` latency/CPU/GPU/RAM/battery benchmarks & tune AIMD ABR

## Milestone 8 — iOS Support
- [ ] Configure iOS permissions, Keychain, `VideoToolbox`, & macOS CI `.ipa` build workflow

## Milestone 9 — Packaging & Advanced Roadmap Features
- [ ] Windows installer, signed Android `.apk`, setup docs & user manual
- [ ] Multi-monitor selection, dynamic resolution, remote audio, idle timeout, diagnostics overlay, clipboard & privacy controls
