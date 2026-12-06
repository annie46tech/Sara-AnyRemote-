# AnyRemote — Browser Remote Desktop Client Architecture

**Target Location:** `website/src/remote-client/` (React + TypeScript)  
**WebRTC Model:** Browser acts as **SDP Offerer** (`UDP/TLS/RTP/SAVPF`), mirroring `mobile-client/` (`flutter_webrtc`) so `host-windows/` (`RemoteDesktopSession.cs`) works consistently without rewriting host WebRTC state.

---

## 1. Compatibility With Existing Windows Host

| Pipeline Stage | Windows Host Expectation | Browser Implementation |
| :--- | :--- | :--- |
| **Device Identity** | `PREFIX-XXXX-XXXX` (Ed25519 + X25519 keys) | Prefix `WEB-XXXX-XXXX` generated via WebCrypto + `@noble/curves`; persisted per browser profile in IndexedDB (`CryptoKey` non-extractable signing key where supported, plus X25519 private key encrypted or session-scoped depending on "Remember this browser"). |
| **Pairing** | QR scan (`anyremote://pair?...`) or 6-digit code via WSS | User pastes/enters Windows Host 6-digit pairing code (or scans/pastes QR link) in `/dashboard` -> cloud WSS relays `pair_request` -> Host `ApprovalDialog` confirms matching 6-digit SAS -> host stores `WEB-XXXX-XXXX` in `DpapiTrustStore`. |
| **Signaling** | HPKE-sealed SDPs/ICE + Ed25519 outer signature | Identical RFC 9180 HPKE (`0x0020/0x0001/0x0003`) implemented in TypeScript using `@noble/curves/ed25519` + WebCrypto HKDF-SHA256 + `@noble/ciphers/chacha` (`[32B enc][ct][16B tag]`), verified against shared C#/Dart vectors. |
| **WebRTC Media** | `H264/90000` (`42e02a` / `42e01f` / `64002a`) `SendOnly` | `pc.addTransceiver('video', { direction: 'recvonly' })` with `RTCRtpTransceiver.setCodecPreferences` prioritizing `video/H264` Constrained Baseline (`42e01f`/`42e02a`) and High (`64002a`). Rendered via `<video autoPlay playsInline />`. |
| **DataChannels** | Pre-created `"control"` (ordered) + `"mouse-move"` (unordered, `maxRetransmits: 0`) | `pc.createDataChannel('control', { ordered: true })` & `pc.createDataChannel('mouse-move', { ordered: false, maxRetransmits: 0 })` created **before** `pc.createOffer()`. |
| **Session Auth** | `session_challenge` -> `session_auth` -> `session_ready` | Sign `session|{sessionId}|{webDeviceId}|{nonce}` with Ed25519 on `"control"` open before expecting video frames or sending input. |
| **Binary Wire Protocol** | Little-Endian `v1` messages `0x01`–`0x08` | Identical TypeScript `WireCodec` over `ArrayBuffer` / `DataView`, tested directly against `shared/protocol/test-vectors/wire-vectors.json`. |

---

## 2. Browser Streaming & Input Architecture

```mermaid
flowchart TB
    subgraph BrowserSession["Browser Remote Client (/remote/:hostId)"]
        PC["RTCPeerConnection\n(SAVPF Offerer, H.264 Hardware Decode)"]
        DC_C["DataChannel: control\n(Reliable Ordered)"]
        DC_M["DataChannel: mouse-move\n(Unordered maxRetransmits=0)"]
        VID["<video> Element\n(Fullscreen + CSS Zoom/Pan Container)"]
        INP["Input Capture Layer\n(Pointer, PointerLock, Wheel, Keyboard, Clipboard)"]
        CODEC["WireCodec TS (v1 Binary)"]
        STATS["Stats Poller (1.5s)\ngetStats() + Host Telemetry (0x08)"]
    end

    PC --> VID
    INP --> CODEC
    CODEC -->|"MouseAbs/MouseRel"| DC_M
    CODEC -->|"Buttons/Wheel/Key/Unicode/ControlJson"| DC_C
    DC_C -->|"TelemetryMessage (0x08)"| STATS
    PC -->|"inbound-rtp / candidate-pair"| STATS
```

### 2.1 Video Rendering, Zoom & Aspect Coordinate Mapping
- Video renders inside a dark container mimicking `BoxFit.contain` (`object-fit: contain`), computing the exact active video rectangle (`videoRect`) from `video.videoWidth` and `video.videoHeight`.
- **Two Pointer Modes:**
  1. **Direct Cursor Mode (Default):** Converts pointer `(clientX, clientY)` minus `videoRect` offset and CSS zoom/pan scale (`(point - panOffset) / zoomScale`) to normalized `0..65535` uint16 desktop coordinates (`MouseAbs 0x01`). Throttled to animation frames (`requestAnimationFrame`, ~60–120 Hz) with monotonically incrementing `sequence`.
  2. **Pointer-Lock Mode (Touchpad / Precision Mode):** Calls `container.requestPointerLock()`, converting `MouseEvent.movementX` / `movementY` directly into signed int16 `MouseRel` (`0x02`) deltas for smooth relative cursor movement without hitting browser window edges.
- **Zoom & Pan:** Ctrl + Wheel or HUD zoom controls (`1.0x`–`4.0x`) zoom CSS transform around cursor focal point, maintaining 1:1 normalized coordinate inverse mapping for clicks.

### 2.2 Mouse, Wheel, Keyboard & Stuck-Key Safety
- **Mouse Buttons:** Maps `pointerdown`/`pointerup` (`0=Left, 1=Middle, 2=Right`) to `MouseButtonMessage` (`0x03`), suppressing default browser `contextmenu` (`e.preventDefault()`) inside the active canvas so Right-Click reaches Windows cleanly.
- **Scrolling:** Normalizes `WheelEvent.deltaMode` (`DOM_DELTA_PIXEL`, `DOM_DELTA_LINE` × 40, `DOM_DELTA_PAGE` × 120) to standard Windows `120`-unit wheel ticks (`MouseWheel 0x04`).
- **Keyboard Mapping:**
  - Physical keys (`KeyboardEvent.code`, e.g., `KeyA`, `Escape`, `ControlLeft`, `MetaLeft`) map via a static `WindowsBrowserKeyMap` table to Win32 `virtualKey` + Set-1 `scanCode` + `isExtended` (`KeyEvent 0x05`).
  - IME / Compose / Non-ASCII characters (`compositionend` or printable keys where key combos are inactive) route cleanly as `UnicodeTextMessage` (`0x06`) to avoid dead-key issues across international layouts.
  - Floating virtual toolbar provides clickable/sticky **Ctrl, Alt, Shift, Win, Esc, Tab, Del, Ctrl+Alt+End** fallback buttons for keys blocked by the OS/browser.
  - **Stuck-Key Safety:** Tracks active pressed keys in a `Set` and unconditionally emits `KeyEvent(isDown=false)` + `MouseButton(isDown=false)` on `window.blur`, `document.visibilitychange`, `fullscreenchange`, WebRTC `disconnect`, and component unmount.

### 2.3 Clipboard & Adaptive Streaming Controls
- **Clipboard (Permission-Gated):** Never polls background clipboard silently. Provides explicit **"Send to PC Clipboard"** button (reads `navigator.clipboard.readText()` on click -> sends `ControlJson` `clipboard_sync` only if host permitted clipboard) and **"Copy PC Clipboard"** toast when host sends `clipboard_sync`.
- **ABR / Quality Selector:** Allows user selection of `Auto 1080p60`, `1080p60`, `720p60`, `1080p30`, sending `quality_request` (`ControlJson`) to Windows Host's `AbrController`.

---

## 3. Browser Limitations & Compatibility Requirements

| Limitation | Technical Cause | Mitigation Strategy |
| :--- | :--- | :--- |
| **Browser OS Shortcuts Intercepted** (`Ctrl+W`, `Ctrl+T`, `Alt+Tab`, `Win` key) | Browser security sandbox reserves tab/window/OS shortcuts even in Web apps. | Support `Fullscreen` + Chromium Keyboard Lock API (`navigator.keyboard.lock(['Escape', 'Tab', ...])`) + floating HUD quick-key buttons (`Win`, `Ctrl`, `Alt`, `Esc`, `Tab`). |
| **HTTPS Required for Core APIs** | `RTCPeerConnection`, `WebCrypto`, `requestPointerLock()`, `navigator.clipboard`, and `Keyboard Lock` are restricted or disabled on insecure `http://` origins. | Strict TLS 1.3 HTTPS (`https://anyremote.app` and `https://localhost` for local dev). |
| **H.264 Codec Support Variance** | Safari / Firefox / Chrome vary in hardware vs Cisco OpenH264 profiles (`42e01f` Baseline vs `64002a` High). | Windows Host already advertises both Constrained Baseline (`42e02a`/`42e01f`) and High (`64002a`). Browser SDP checks `RTCRtpReceiver.getCapabilities('video')` and falls back cleanly if only Baseline is hardware-accelerated. |
| **Windows UAC / Secure Desktop** | Host-side non-elevated Win32 `SendInput` cannot control elevated Admin dialogs or Lock Screen (`Win32Error=5`). | Display non-intrusive status banner in Browser HUD when host reports UIPI/elevated desktop pause. |
| **Supported Browsers (Target Matrix)** | Desktop Chrome 120+, Edge 120+, Firefox 122+, Safari 17.4+. | Feature-detect WebRTC DataChannels, H.264 decode, and `@noble` ChaCha20 fallback on browsers lacking native WebCrypto `ChaCha20-Poly1305`. |
