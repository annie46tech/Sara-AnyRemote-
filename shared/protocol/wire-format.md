# AnyRemote — Binary Input & Control Wire Protocol (`v1`)

This specification defines the canonical wire format shared between the **Windows Host** (`AnyRemote.Core`) and the **Mobile Client** (`mobile-client/lib/core/protocol`).

All multi-byte integers are **Little-Endian**.

---

## 1. WebRTC DataChannel Split

| Channel Label | Ordered | MaxRetransmits | Purpose |
| :--- | :--- | :--- | :--- |
| `mouse-move` | `false` | `0` | High-frequency cursor motion (`0x01`, `0x02`) — drops stale frames instead of stalling on head-of-line loss |
| `control` | `true` | `null` (reliable) | Auth challenge-response, clicks, scroll, keyboard, clipboard, ABR/quality commands, telemetry |

---

## 2. Binary Frame Header (4 Bytes)

Every binary DataChannel message starts with a 4-byte header:

| Offset | Field | Type | Description |
| :--- | :--- | :--- | :--- |
| `0` | `Version` | `uint8` | Must be `0x01` |
| `1` | `MsgType` | `uint8` | Packet type identifier (see Section 3) |
| `2..3` | `Flags` | `uint16` | Message-specific bitflags (`LE`) |

---

## 3. Packet Types

### `0x01` — `MouseAbs` (Absolute Cursor Move, 12 bytes total)
Used by Direct Touch Mode and External Mouse over normalized canvas coordinates.

| Offset | Field | Type | Description |
| :--- | :--- | :--- | :--- |
| `0..3` | Header | `4 B` | `Version=0x01`, `MsgType=0x01`, `Flags=ButtonMask` |
| `4..5` | `X` | `uint16` | Normalized X coordinate in `[0, 65535]` |
| `6..7` | `Y` | `uint16` | Normalized Y coordinate in `[0, 65535]` |
| `8..11` | `Seq` | `uint32` | Monotonic packet sequence number (stale packet guard on unordered channel) |

### `0x02` — `MouseRel` (Relative Cursor Move / Trackpad Mode, 12 bytes total)
Used by Trackpad / Virtual Mouse Mode.

| Offset | Field | Type | Description |
| :--- | :--- | :--- | :--- |
| `0..3` | Header | `4 B` | `Version=0x01`, `MsgType=0x02`, `Flags=ButtonMask` |
| `4..5` | `DeltaX` | `int16` | Horizontal pixel delta |
| `6..7` | `DeltaY` | `int16` | Vertical pixel delta |
| `8..11` | `Seq` | `uint32` | Monotonic packet sequence number |

### `0x03` — `MouseButton` (Button Down/Up, 10 bytes total)

`Flags`: `0x0001` = Down (`0x0000` = Up).

| Offset | Field | Type | Description |
| :--- | :--- | :--- | :--- |
| `0..3` | Header | `4 B` | `Version=0x01`, `MsgType=0x03`, `Flags` (`bit 0`: `1=Down, 0=Up`, `bit 1`: `1=HasNormalizedCoords`) |
| `4` | `Button` | `uint8` | `1=Left`, `2=Right`, `3=Middle`, `4=X1`, `5=X2` |
| `5` | `ClickCount` | `uint8` | `1` (single) or `2` (double-click helper hint) |
| `6..7` | `X` | `uint16` | Optional normalized X `[0, 65535]` |
| `8..9` | `Y` | `uint16` | Optional normalized Y `[0, 65535]` |

### `0x04` — `MouseWheel` (Scroll, 8 bytes total)

| Offset | Field | Type | Description |
| :--- | :--- | :--- | :--- |
| `0..3` | Header | `4 B` | `Version=0x01`, `MsgType=0x04`, `Flags=0` |
| `4..5` | `DeltaX` | `int16` | Horizontal wheel delta (Windows `WHEEL_DELTA = 120` scale) |
| `6..7` | `DeltaY` | `int16` | Vertical wheel delta (`+120` = scroll up, `-120` = scroll down) |

### `0x05` — `KeyEvent` (Keyboard Down/Up, 10 bytes total)

`Flags`: `bit 0` (`0x0001`) = KeyDown (`0` = KeyUp), `bit 1` (`0x0002`) = ExtendedKey (`KEYEVENTF_EXTENDEDKEY`), `bit 2` (`0x0004`) = UseScanCode.

| Offset | Field | Type | Description |
| :--- | :--- | :--- | :--- |
| `0..3` | Header | `4 B` | `Version=0x01`, `MsgType=0x05`, `Flags` |
| `4..5` | `VirtualKey` | `uint16` | Windows `VK_*` virtual key code |
| `6..7` | `ScanCode` | `uint16` | Hardware PS/2 Set-1 scan code (for games / Bluetooth HID) |
| `8..9` | `Modifiers` | `uint16` | Bitmask: `1=Ctrl`, `2=Alt`, `4=Shift`, `8=Win` |

### `0x06` — `UnicodeText` (UTF-8 String Injection, `6 + Len` bytes)
Used by mobile soft keyboards for IME / international / emoji text input.

| Offset | Field | Type | Description |
| :--- | :--- | :--- | :--- |
| `0..3` | Header | `4 B` | `Version=0x01`, `MsgType=0x06`, `Flags=0` |
| `4..5` | `ByteLength` | `uint16` | UTF-8 payload byte count (`<= 4096`) |
| `6..N` | `Utf8Bytes` | `bytes` | UTF-8 encoded string |

### `0x07` — `ControlJson` (Reliable JSON Envelope, `6 + Len` bytes)
Carries authenticated session challenge-response, clipboard sync (when permitted), stream quality presets, keyframe requests, and keepalive pings.

| Offset | Field | Type | Description |
| :--- | :--- | :--- | :--- |
| `0..3` | Header | `4 B` | `Version=0x01`, `MsgType=0x07`, `Flags=0` |
| `4..5` | `ByteLength` | `uint16` | UTF-8 JSON payload byte count (`<= 32768`) |
| `6..N` | `JsonBytes` | `bytes` | UTF-8 JSON object `{"type": "...", ...}` |

### `0x08` — `Telemetry` (Host -> Client Live Stats, 16 bytes total)

| Offset | Field | Type | Description |
| :--- | :--- | :--- | :--- |
| `0..3` | Header | `4 B` | `Version=0x01`, `MsgType=0x08`, `Flags` (`bit 0=HwEncoded`, `bit 1=Hevc`) |
| `4..5` | `Width` | `uint16` | Active encoded stream width |
| `6..7` | `Height` | `uint16` | Active encoded stream height |
| `8` | `Fps` | `uint8` | Current measured FPS |
| `9` | `LossPercentX10` | `uint8` | Packet loss percentage × 10 |
| `10..11` | `BitrateKbps` | `uint16` | Current encoder bitrate (kbps) |
| `12..13` | `RttMs` | `uint16` | Measured RTT in ms |
| `14..15` | `EncodeTimeUs10` | `uint16` | GPU encode latency in units of 10 microseconds |
