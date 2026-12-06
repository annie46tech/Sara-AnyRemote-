import { utf8Decode, utf8Encode } from '../crypto/baseCodecs';

export const PROTOCOL_VERSION = 0x01;
export const MAX_UNICODE_BYTES = 4096;
export const MAX_CONTROL_JSON_BYTES = 32768;

export enum WireMessageType {
  MouseAbs = 0x01,
  MouseRel = 0x02,
  MouseButton = 0x03,
  MouseWheel = 0x04,
  KeyEvent = 0x05,
  UnicodeText = 0x06,
  ControlJson = 0x07,
  Telemetry = 0x08,
}

export enum RemoteMouseButton {
  Left = 1,
  Right = 2,
  Middle = 3,
  XButton1 = 4,
  XButton2 = 5,
}

export interface MouseAbsMsg {
  kind: 'MouseAbs';
  x: number;
  y: number;
  buttonMask: number;
  seq: number;
}

export interface MouseRelMsg {
  kind: 'MouseRel';
  dx: number;
  dy: number;
  buttonMask: number;
  seq: number;
}

export interface MouseButtonMsg {
  kind: 'MouseButton';
  button: RemoteMouseButton;
  isDown: boolean;
  hasNormalizedCoords: boolean;
  clickCount: number;
  x: number;
  y: number;
}

export interface MouseWheelMsg {
  kind: 'MouseWheel';
  dx: number;
  dy: number;
}

export interface KeyEventMsg {
  kind: 'KeyEvent';
  virtualKey: number;
  scanCode: number;
  isDown: boolean;
  isExtended: boolean;
  useScanCode: boolean;
  modifiers: number;
}

export interface UnicodeTextMsg {
  kind: 'UnicodeText';
  text: string;
}

export interface ControlJsonMsg {
  kind: 'ControlJson';
  json: string;
}

export interface TelemetryMsg {
  kind: 'Telemetry';
  width: number;
  height: number;
  fps: number;
  lossPercent: number;
  bitrateKbps: number;
  rttMs: number;
  encodeTimeUs: number;
  isHardwareEncoded: boolean;
  isHevc: boolean;
}

export type WireMessage =
  | MouseAbsMsg
  | MouseRelMsg
  | MouseButtonMsg
  | MouseWheelMsg
  | KeyEventMsg
  | UnicodeTextMsg
  | ControlJsonMsg
  | TelemetryMsg;

function writeHeader(view: DataView, msgType: WireMessageType, flags: number): void {
  view.setUint8(0, PROTOCOL_VERSION);
  view.setUint8(1, msgType);
  view.setUint16(2, flags & 0xffff, true);
}

export function encodeWireMessage(msg: WireMessage): Uint8Array {
  switch (msg.kind) {
    case 'MouseAbs': {
      const buf = new Uint8Array(12);
      const view = new DataView(buf.buffer);
      writeHeader(view, WireMessageType.MouseAbs, msg.buttonMask);
      view.setUint16(4, msg.x & 0xffff, true);
      view.setUint16(6, msg.y & 0xffff, true);
      view.setUint32(8, msg.seq >>> 0, true);
      return buf;
    }
    case 'MouseRel': {
      const buf = new Uint8Array(12);
      const view = new DataView(buf.buffer);
      writeHeader(view, WireMessageType.MouseRel, msg.buttonMask);
      view.setInt16(4, msg.dx, true);
      view.setInt16(6, msg.dy, true);
      view.setUint32(8, msg.seq >>> 0, true);
      return buf;
    }
    case 'MouseButton': {
      const flags = (msg.isDown ? 1 : 0) | (msg.hasNormalizedCoords ? 2 : 0);
      const buf = new Uint8Array(10);
      const view = new DataView(buf.buffer);
      writeHeader(view, WireMessageType.MouseButton, flags);
      view.setUint8(4, msg.button);
      view.setUint8(5, msg.clickCount & 0xff);
      view.setUint16(6, msg.x & 0xffff, true);
      view.setUint16(8, msg.y & 0xffff, true);
      return buf;
    }
    case 'MouseWheel': {
      const buf = new Uint8Array(8);
      const view = new DataView(buf.buffer);
      writeHeader(view, WireMessageType.MouseWheel, 0);
      view.setInt16(4, msg.dx, true);
      view.setInt16(6, msg.dy, true);
      return buf;
    }
    case 'KeyEvent': {
      const flags =
        (msg.isDown ? 1 : 0) | (msg.isExtended ? 2 : 0) | (msg.useScanCode ? 4 : 0);
      const buf = new Uint8Array(10);
      const view = new DataView(buf.buffer);
      writeHeader(view, WireMessageType.KeyEvent, flags);
      view.setUint16(4, msg.virtualKey & 0xffff, true);
      view.setUint16(6, msg.scanCode & 0xffff, true);
      view.setUint16(8, msg.modifiers & 0xffff, true);
      return buf;
    }
    case 'UnicodeText': {
      const txtBytes = utf8Encode(msg.text);
      if (txtBytes.length > MAX_UNICODE_BYTES) {
        throw new Error(`UnicodeText exceeds ${MAX_UNICODE_BYTES} bytes.`);
      }
      const buf = new Uint8Array(6 + txtBytes.length);
      const view = new DataView(buf.buffer);
      writeHeader(view, WireMessageType.UnicodeText, 0);
      view.setUint16(4, txtBytes.length, true);
      buf.set(txtBytes, 6);
      return buf;
    }
    case 'ControlJson': {
      const jsonBytes = utf8Encode(msg.json);
      if (jsonBytes.length > MAX_CONTROL_JSON_BYTES) {
        throw new Error(`ControlJson exceeds ${MAX_CONTROL_JSON_BYTES} bytes.`);
      }
      const buf = new Uint8Array(6 + jsonBytes.length);
      const view = new DataView(buf.buffer);
      writeHeader(view, WireMessageType.ControlJson, 0);
      view.setUint16(4, jsonBytes.length, true);
      buf.set(jsonBytes, 6);
      return buf;
    }
    case 'Telemetry': {
      const flags = (msg.isHardwareEncoded ? 1 : 0) | (msg.isHevc ? 2 : 0);
      const buf = new Uint8Array(16);
      const view = new DataView(buf.buffer);
      writeHeader(view, WireMessageType.Telemetry, flags);
      view.setUint16(4, msg.width & 0xffff, true);
      view.setUint16(6, msg.height & 0xffff, true);
      view.setUint8(8, msg.fps & 0xff);
      view.setUint8(9, Math.round(msg.lossPercent * 10) & 0xff);
      view.setUint16(10, msg.bitrateKbps & 0xffff, true);
      view.setUint16(12, msg.rttMs & 0xffff, true);
      view.setUint16(14, Math.round(msg.encodeTimeUs / 10) & 0xffff, true);
      return buf;
    }
  }
}

export function decodeWireMessage(data: Uint8Array): WireMessage {
  if (data.length < 4) throw new Error('Wire frame shorter than 4-byte header.');
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const version = view.getUint8(0);
  if (version !== PROTOCOL_VERSION) throw new Error(`Unsupported wire version ${version}.`);
  const type = view.getUint8(1) as WireMessageType;
  const flags = view.getUint16(2, true);

  switch (type) {
    case WireMessageType.MouseAbs:
      return {
        kind: 'MouseAbs',
        buttonMask: flags,
        x: view.getUint16(4, true),
        y: view.getUint16(6, true),
        seq: view.getUint32(8, true),
      };
    case WireMessageType.MouseRel:
      return {
        kind: 'MouseRel',
        buttonMask: flags,
        dx: view.getInt16(4, true),
        dy: view.getInt16(6, true),
        seq: view.getUint32(8, true),
      };
    case WireMessageType.MouseButton:
      return {
        kind: 'MouseButton',
        button: view.getUint8(4) as RemoteMouseButton,
        clickCount: view.getUint8(5),
        isDown: (flags & 1) !== 0,
        hasNormalizedCoords: (flags & 2) !== 0,
        x: view.getUint16(6, true),
        y: view.getUint16(8, true),
      };
    case WireMessageType.MouseWheel:
      return {
        kind: 'MouseWheel',
        dx: view.getInt16(4, true),
        dy: view.getInt16(6, true),
      };
    case WireMessageType.KeyEvent:
      return {
        kind: 'KeyEvent',
        isDown: (flags & 1) !== 0,
        isExtended: (flags & 2) !== 0,
        useScanCode: (flags & 4) !== 0,
        virtualKey: view.getUint16(4, true),
        scanCode: view.getUint16(6, true),
        modifiers: view.getUint16(8, true),
      };
    case WireMessageType.UnicodeText: {
      const len = view.getUint16(4, true);
      return {
        kind: 'UnicodeText',
        text: utf8Decode(data.subarray(6, 6 + len)),
      };
    }
    case WireMessageType.ControlJson: {
      const len = view.getUint16(4, true);
      return {
        kind: 'ControlJson',
        json: utf8Decode(data.subarray(6, 6 + len)),
      };
    }
    case WireMessageType.Telemetry:
      return {
        kind: 'Telemetry',
        isHardwareEncoded: (flags & 1) !== 0,
        isHevc: (flags & 2) !== 0,
        width: view.getUint16(4, true),
        height: view.getUint16(6, true),
        fps: view.getUint8(8),
        lossPercent: view.getUint8(9) / 10,
        bitrateKbps: view.getUint16(10, true),
        rttMs: view.getUint16(12, true),
        encodeTimeUs: view.getUint16(14, true) * 10,
      };
    default:
      throw new Error(`Unknown wire message type 0x${Number(type).toString(16)}`);
  }
}
