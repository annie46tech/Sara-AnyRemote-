export interface WindowsKeySpec {
  vk: number;
  scanCode: number;
  extended?: boolean;
}

const KEY_CODE_MAP: Record<string, WindowsKeySpec> = {
  Escape: { vk: 0x1b, scanCode: 0x01 },
  Backspace: { vk: 0x08, scanCode: 0x0e },
  Tab: { vk: 0x09, scanCode: 0x0f },
  Enter: { vk: 0x0d, scanCode: 0x1c },
  NumpadEnter: { vk: 0x0d, scanCode: 0x1c, extended: true },
  Space: { vk: 0x20, scanCode: 0x39 },
  ControlLeft: { vk: 0xa2, scanCode: 0x1d },
  ControlRight: { vk: 0xa3, scanCode: 0x1d, extended: true },
  ShiftLeft: { vk: 0xa0, scanCode: 0x2a },
  ShiftRight: { vk: 0xa1, scanCode: 0x36 },
  AltLeft: { vk: 0xa4, scanCode: 0x38 },
  AltRight: { vk: 0xa5, scanCode: 0x38, extended: true },
  MetaLeft: { vk: 0x5b, scanCode: 0x5b, extended: true },
  MetaRight: { vk: 0x5c, scanCode: 0x5c, extended: true },
  Delete: { vk: 0x2e, scanCode: 0x53, extended: true },
  Insert: { vk: 0x2d, scanCode: 0x52, extended: true },
  Home: { vk: 0x24, scanCode: 0x47, extended: true },
  End: { vk: 0x23, scanCode: 0x4f, extended: true },
  PageUp: { vk: 0x21, scanCode: 0x49, extended: true },
  PageDown: { vk: 0x22, scanCode: 0x51, extended: true },
  ArrowUp: { vk: 0x26, scanCode: 0x48, extended: true },
  ArrowDown: { vk: 0x28, scanCode: 0x50, extended: true },
  ArrowLeft: { vk: 0x25, scanCode: 0x4b, extended: true },
  ArrowRight: { vk: 0x27, scanCode: 0x4d, extended: true },
  CapsLock: { vk: 0x14, scanCode: 0x3a },
  Minus: { vk: 0xbd, scanCode: 0x0c },
  Equal: { vk: 0xbb, scanCode: 0x0d },
  BracketLeft: { vk: 0xdb, scanCode: 0x1a },
  BracketRight: { vk: 0xdd, scanCode: 0x1b },
  Backslash: { vk: 0xdc, scanCode: 0x2b },
  Semicolon: { vk: 0xba, scanCode: 0x27 },
  Quote: { vk: 0xde, scanCode: 0x28 },
  Backquote: { vk: 0xc0, scanCode: 0x29 },
  Comma: { vk: 0xbc, scanCode: 0x33 },
  Period: { vk: 0xbe, scanCode: 0x34 },
  Slash: { vk: 0xbf, scanCode: 0x35 },
};

// Populate A-Z (KeyA..KeyZ) with matching Set-1 scan codes
const LETTER_SCANS: Record<string, number> = {
  KeyQ: 0x10, KeyW: 0x11, KeyE: 0x12, KeyR: 0x13, KeyT: 0x14, KeyY: 0x15, KeyU: 0x16, KeyI: 0x17, KeyO: 0x18, KeyP: 0x19,
  KeyA: 0x1e, KeyS: 0x1f, KeyD: 0x20, KeyF: 0x21, KeyG: 0x22, KeyH: 0x23, KeyJ: 0x24, KeyK: 0x25, KeyL: 0x26,
  KeyZ: 0x2c, KeyX: 0x2d, KeyC: 0x2e, KeyV: 0x2f, KeyB: 0x30, KeyN: 0x31, KeyM: 0x32,
};
for (const [code, scanCode] of Object.entries(LETTER_SCANS)) {
  KEY_CODE_MAP[code] = { vk: code.charCodeAt(3), scanCode };
}

// Populate Digit1..Digit9, Digit0
for (let i = 1; i <= 9; i++) {
  KEY_CODE_MAP[`Digit${i}`] = { vk: 0x30 + i, scanCode: 0x01 + i };
}
KEY_CODE_MAP.Digit0 = { vk: 0x30, scanCode: 0x0b };

// Function keys F1..F12
for (let i = 1; i <= 10; i++) {
  KEY_CODE_MAP[`F${i}`] = { vk: 0x70 + (i - 1), scanCode: 0x3b + (i - 1) };
}
KEY_CODE_MAP.F11 = { vk: 0x7a, scanCode: 0x57 };
KEY_CODE_MAP.F12 = { vk: 0x7b, scanCode: 0x58 };

export function resolveWindowsKey(code: string): WindowsKeySpec | null {
  return KEY_CODE_MAP[code] ?? null;
}

export function getModifierMask(evt: {
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}): number {
  return (
    (evt.ctrlKey ? 1 : 0) |
    (evt.altKey ? 2 : 0) |
    (evt.shiftKey ? 4 : 0) |
    (evt.metaKey ? 8 : 0)
  );
}

/**
 * Normalizes DOM WheelEvent delta modes into Windows WHEEL_DELTA (120-unit ticks).
 */
export function normalizeWheelDelta(deltaY: number, deltaMode: number): number {
  let px = deltaY;
  if (deltaMode === 1) px *= 40;
  else if (deltaMode === 2) px *= 120;
  // Negate because DOM positive deltaY scrolls down while Win32 +120 scrolls up
  return Math.max(-32768, Math.min(32767, Math.round(-px * (120 / 100))));
}

/**
 * Maps browser canvas pointer coordinates inside an object-fit:contain <video> stage
 * to normalized Windows desktop [0..65535] coordinates, accounting for letterboxing & zoom.
 */
export function mapClientPointToNormalized(params: {
  clientX: number;
  clientY: number;
  stageRect: { left: number; top: number; width: number; height: number };
  videoWidth: number;
  videoHeight: number;
  zoom?: number;
}): { x: number; y: number } {
  const { clientX, clientY, stageRect, videoWidth, videoHeight } = params;
  const sw = Math.max(1, stageRect.width);
  const sh = Math.max(1, stageRect.height);
  const vw = Math.max(1, videoWidth);
  const vh = Math.max(1, videoHeight);

  const stageAspect = sw / sh;
  const videoAspect = vw / vh;
  let renderW = sw;
  let renderH = sh;
  let offsetX = 0;
  let offsetY = 0;

  if (stageAspect > videoAspect) {
    renderH = sh;
    renderW = sh * videoAspect;
    offsetX = (sw - renderW) / 2;
  } else {
    renderW = sw;
    renderH = sw / videoAspect;
    offsetY = (sh - renderH) / 2;
  }

  const normX = Math.max(0, Math.min(1, (clientX - stageRect.left - offsetX) / Math.max(1, renderW)));
  const normY = Math.max(0, Math.min(1, (clientY - stageRect.top - offsetY) / Math.max(1, renderH)));

  return {
    x: Math.round(normX * 65535),
    y: Math.round(normY * 65535),
  };
}
