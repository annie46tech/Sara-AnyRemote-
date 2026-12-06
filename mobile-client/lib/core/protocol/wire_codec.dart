import 'dart:convert';
import 'dart:typed_data';
import 'wire_messages.dart';

/// Canonical Little-Endian binary encoder/decoder matching host-windows WireCodec.cs
/// and shared/protocol/wire-format.md.
class WireCodec {
  WireCodec._();

  static const int protocolVersion = 0x01;

  static Uint8List encode(WireMessage message) {
    switch (message) {
      case MouseAbsMessage m:
        final buf = Uint8List(12);
        final bd = ByteData.sublistView(buf);
        buf[0] = protocolVersion;
        buf[1] = WireMessageType.mouseAbs;
        bd.setUint16(2, m.buttonMask & 0xFFFF, Endian.little);
        bd.setUint16(4, m.x.clamp(0, 65535), Endian.little);
        bd.setUint16(6, m.y.clamp(0, 65535), Endian.little);
        bd.setUint32(8, m.sequence & 0xFFFFFFFF, Endian.little);
        return buf;

      case MouseRelMessage m:
        final buf = Uint8List(12);
        final bd = ByteData.sublistView(buf);
        buf[0] = protocolVersion;
        buf[1] = WireMessageType.mouseRel;
        bd.setUint16(2, m.buttonMask & 0xFFFF, Endian.little);
        bd.setInt16(4, m.dx.clamp(-32768, 32767), Endian.little);
        bd.setInt16(6, m.dy.clamp(-32768, 32767), Endian.little);
        bd.setUint32(8, m.sequence & 0xFFFFFFFF, Endian.little);
        return buf;

      case MouseButtonMessage m:
        final hasCoords = m.x != null && m.y != null;
        var flags = m.isDown ? MouseButtonFlags.down : MouseButtonFlags.none;
        if (hasCoords) flags |= MouseButtonFlags.hasCoords;

        final buf = Uint8List(10);
        final bd = ByteData.sublistView(buf);
        buf[0] = protocolVersion;
        buf[1] = WireMessageType.mouseButton;
        bd.setUint16(2, flags, Endian.little);
        buf[4] = m.button & 0xFF;
        buf[5] = m.clicks & 0xFF;
        bd.setUint16(6, (m.x ?? 0).clamp(0, 65535), Endian.little);
        bd.setUint16(8, (m.y ?? 0).clamp(0, 65535), Endian.little);
        return buf;

      case MouseWheelMessage m:
        final buf = Uint8List(8);
        final bd = ByteData.sublistView(buf);
        buf[0] = protocolVersion;
        buf[1] = WireMessageType.mouseWheel;
        bd.setUint16(2, 0, Endian.little);
        bd.setInt16(4, m.dx.clamp(-32768, 32767), Endian.little);
        bd.setInt16(6, m.dy.clamp(-32768, 32767), Endian.little);
        return buf;

      case KeyEventMessage m:
        var flags = m.isDown ? KeyEventFlags.down : KeyEventFlags.none;
        if (m.isExtended) flags |= KeyEventFlags.extended;
        if (m.useScanCode) flags |= KeyEventFlags.useScanCode;

        final buf = Uint8List(10);
        final bd = ByteData.sublistView(buf);
        buf[0] = protocolVersion;
        buf[1] = WireMessageType.keyEvent;
        bd.setUint16(2, flags, Endian.little);
        bd.setUint16(4, m.virtualKey & 0xFFFF, Endian.little);
        bd.setUint16(6, m.scanCode & 0xFFFF, Endian.little);
        bd.setUint16(8, m.modifiers & 0xFFFF, Endian.little);
        return buf;

      case UnicodeTextMessage m:
        final textBytes = utf8.encode(m.text);
        final byteLen = textBytes.length > 65535 ? 65535 : textBytes.length;
        final buf = Uint8List(6 + byteLen);
        final bd = ByteData.sublistView(buf);
        buf[0] = protocolVersion;
        buf[1] = WireMessageType.unicodeText;
        bd.setUint16(2, 0, Endian.little);
        bd.setUint16(4, byteLen, Endian.little);
        buf.setRange(6, 6 + byteLen, textBytes);
        return buf;

      case ControlJsonMessage m:
        final jsonBytes = utf8.encode(m.json);
        final byteLen = jsonBytes.length > 65535 ? 65535 : jsonBytes.length;
        final buf = Uint8List(6 + byteLen);
        final bd = ByteData.sublistView(buf);
        buf[0] = protocolVersion;
        buf[1] = WireMessageType.controlJson;
        bd.setUint16(2, 0, Endian.little);
        bd.setUint16(4, byteLen, Endian.little);
        buf.setRange(6, 6 + byteLen, jsonBytes);
        return buf;

      case TelemetryMessage m:
        var flags = 0;
        if (m.isHardwareEncoder) flags |= 1;
        if (m.isHevc) flags |= 2;

        final buf = Uint8List(16);
        final bd = ByteData.sublistView(buf);
        buf[0] = protocolVersion;
        buf[1] = WireMessageType.telemetry;
        bd.setUint16(2, flags, Endian.little);
        bd.setUint16(4, m.width & 0xFFFF, Endian.little);
        bd.setUint16(6, m.height & 0xFFFF, Endian.little);
        buf[8] = m.fps & 0xFF;
        buf[9] = m.lossPercentX10 & 0xFF;
        bd.setUint16(10, m.bitrateKbps & 0xFFFF, Endian.little);
        bd.setUint16(12, m.rttMs & 0xFFFF, Endian.little);
        bd.setUint16(14, m.encodeTimeUsX10 & 0xFFFF, Endian.little);
        return buf;
    }
  }

  static WireMessage decode(Uint8List packet) {
    if (packet.length < 4) {
      throw FormatException('Packet too short: ${packet.length} bytes.');
    }
    if (packet[0] != protocolVersion) {
      throw FormatException('Unsupported protocol version: ${packet[0]}.');
    }

    final bd = ByteData.sublistView(packet);
    final type = packet[1];

    switch (type) {
      case WireMessageType.mouseAbs:
        if (packet.length < 12) throw const FormatException('Truncated MouseAbs packet.');
        return MouseAbsMessage(
          buttonMask: bd.getUint16(2, Endian.little),
          x: bd.getUint16(4, Endian.little),
          y: bd.getUint16(6, Endian.little),
          sequence: bd.getUint32(8, Endian.little),
        );

      case WireMessageType.mouseRel:
        if (packet.length < 12) throw const FormatException('Truncated MouseRel packet.');
        return MouseRelMessage(
          buttonMask: bd.getUint16(2, Endian.little),
          dx: bd.getInt16(4, Endian.little),
          dy: bd.getInt16(6, Endian.little),
          sequence: bd.getUint32(8, Endian.little),
        );

      case WireMessageType.mouseButton:
        if (packet.length < 10) throw const FormatException('Truncated MouseButton packet.');
        final flags = bd.getUint16(2, Endian.little);
        final hasCoords = (flags & MouseButtonFlags.hasCoords) != 0;
        return MouseButtonMessage(
          button: packet[4],
          isDown: (flags & MouseButtonFlags.down) != 0,
          clicks: packet[5],
          x: hasCoords ? bd.getUint16(6, Endian.little) : null,
          y: hasCoords ? bd.getUint16(8, Endian.little) : null,
        );

      case WireMessageType.mouseWheel:
        if (packet.length < 8) throw const FormatException('Truncated MouseWheel packet.');
        return MouseWheelMessage(
          dx: bd.getInt16(4, Endian.little),
          dy: bd.getInt16(6, Endian.little),
        );

      case WireMessageType.keyEvent:
        if (packet.length < 10) throw const FormatException('Truncated KeyEvent packet.');
        final flags = bd.getUint16(2, Endian.little);
        return KeyEventMessage(
          virtualKey: bd.getUint16(4, Endian.little),
          scanCode: bd.getUint16(6, Endian.little),
          isDown: (flags & KeyEventFlags.down) != 0,
          isExtended: (flags & KeyEventFlags.extended) != 0,
          useScanCode: (flags & KeyEventFlags.useScanCode) != 0,
          modifiers: bd.getUint16(8, Endian.little),
        );

      case WireMessageType.unicodeText:
        if (packet.length < 6) throw const FormatException('Truncated UnicodeText packet.');
        final len = bd.getUint16(4, Endian.little);
        if (packet.length < 6 + len) throw const FormatException('Truncated UnicodeText body.');
        return UnicodeTextMessage(utf8.decode(packet.sublist(6, 6 + len)));

      case WireMessageType.controlJson:
        if (packet.length < 6) throw const FormatException('Truncated ControlJson packet.');
        final len = bd.getUint16(4, Endian.little);
        if (packet.length < 6 + len) throw const FormatException('Truncated ControlJson body.');
        return ControlJsonMessage(utf8.decode(packet.sublist(6, 6 + len)));

      case WireMessageType.telemetry:
        if (packet.length < 16) throw const FormatException('Truncated Telemetry packet.');
        final flags = bd.getUint16(2, Endian.little);
        return TelemetryMessage(
          width: bd.getUint16(4, Endian.little),
          height: bd.getUint16(6, Endian.little),
          fps: packet[8],
          lossPercentX10: packet[9],
          bitrateKbps: bd.getUint16(10, Endian.little),
          rttMs: bd.getUint16(12, Endian.little),
          encodeTimeUsX10: bd.getUint16(14, Endian.little),
          isHardwareEncoder: (flags & 1) != 0,
          isHevc: (flags & 2) != 0,
        );

      default:
        throw FormatException('Unknown wire message type: 0x${type.toRadixString(16)}.');
    }
  }
}
