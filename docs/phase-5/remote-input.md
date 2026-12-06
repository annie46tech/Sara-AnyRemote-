# Sara (AnyRemote) — Browser Remote Input & Safety

**Modules:** `browser-client/src/protocol/wireCodec.ts`, `browser-client/src/protocol/keyMap.ts`, `browser-client/src/pages/RemoteSessionPage.tsx`

---

## 1. Binary Input Pipeline (`v1` Little-Endian)

1. **Mouse Movement:**
   - **Direct Cursor Mode (`MouseAbs 0x01`):** Converts browser `(clientX, clientY)` using `mapClientPointToNormalized()` (computing `object-fit: contain` active video rectangle + clamping `[0..65535]`) and sends at `~60 Hz` over unreliable unordered `"mouse-move"` DataChannel (`maxRetransmits: 0`).
   - **Touchpad Mode (`MouseRel 0x02`):** Uses Browser Pointer Lock deltas (`movementX`, `movementY`) when active.
2. **Mouse Clicks & Scroll:**
   - Suppresses `contextmenu` inside the canvas so right-click transmits cleanly via `MouseButton (0x03)` (`Left=1`, `Right=2`, `Middle=3`).
   - Normalizes `DOM_DELTA_PIXEL`, `DOM_DELTA_LINE`, and `DOM_DELTA_PAGE` wheel events to Windows `WHEEL_DELTA` (`±120`) ticks (`MouseWheel 0x04`).
3. **Keyboard & Unicode:**
   - Physical `KeyboardEvent.code` maps via `resolveWindowsKey()` to Win32 `VK_*` + Set-1 scan code + `isExtended` (`KeyEvent 0x05`) with modifier flags (`Ctrl=1, Alt=2, Shift=4, Win=8`). Non-mapped printable characters route cleanly through `UnicodeText (0x06)`.
   - Touch-friendly HUD drawer (`Keys` button) injects `Esc`, `Tab`, `Win`, `Del`, `L-Click`, `R-Click`.

---

## 2. Authorization & Stuck-Key Safety Controls

- **Unauthenticated Rejection:** Windows Host (`RemoteDesktopSession.cs`) ignores binary input on both DataChannels until `session_auth` (`Ed25519` signature) succeeds. Browser manager likewise tracks `sessionReady` before transmitting input frames.
- **Browser Cleanup Hooks:** `BrowserRemoteSessionManager.releaseAllHeldInputs()` dispatches `isDown: false` frames for every active held key & mouse button on `window.blur`, `document.visibilitychange`, `fullscreenchange`, ICE disconnect, DataChannel close, and unmount.
- **Host Failsafe Preserved:** Windows `Win32InputInjector.ReleaseAllInputs()` remains mandatory on any signaling/WebRTC/DataChannel teardown.
