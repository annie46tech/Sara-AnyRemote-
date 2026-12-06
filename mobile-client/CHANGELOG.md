# AnyRemote Mobile Client — Changelog

## 0.2.0-beta.1 (Build 2)
- Added dedicated Android release keystore signing configuration (`key.properties` / CI environment variable support).
- Added real-time WebRTC `inbound-rtp` receiver telemetry (`rxBitrateKbps`, packet loss %, decoder implementation, RTT latency).
- Fixed `RemoteControlScreen.dispose()` Riverpod unmount reference and soft-keyboard trailing `KeyUp` repeat events.
- Added LAN mDNS (`_anyremote._tcp.local`) discovery with `WifiManager.MulticastLock` + QR & 6-digit manual pairing over `LanSignalingClient`.
- Built Home, Pairing, Connection Preview, and Fullscreen Remote Control UI with Dark/Light Material 3 themes, Touchpad/Direct Touch, Pinch-Zoom, 2-finger Scroll, Virtual Keyboard, and Shortcut Keys (`Ctrl`, `Alt`, `Shift`, `Win`, `Esc`, `Tab`, `Del`).

## 0.1.0 (Build 1)
- Initial Android Milestone 2 client implementation and canonical wire-protocol/HPKE interop with Windows Host.
