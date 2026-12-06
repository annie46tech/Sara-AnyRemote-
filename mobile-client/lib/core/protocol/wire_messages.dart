import 'dart:typed_data';

class WireMessageType {
  WireMessageType._();

  static const int mouseAbs = 0x01;
  static const int mouseRel = 0x02;
  static const int mouseButton = 0x03;
  static const int mouseWheel = 0x04;
  static const int keyEvent = 0x05;
  static const int unicodeText = 0x06;
  static const int controlJson = 0x07;
  static const int telemetry = 0x08;
}

class RemoteMouseButton {
  RemoteMouseButton._();

  static const int left = 1;
  static const int right = 2;
  static const int middle = 3;
}

class MouseButtonMask {
  MouseButtonMask._();

  static const int none = 0;
  static const int left = 1 << 0;
  static const int right = 1 << 1;
  static const int middle = 1 << 2;
}

class MouseButtonFlags {
  MouseButtonFlags._();

  static const int none = 0;
  static const int down = 1 << 0;
  static const int hasCoords = 1 << 1;
}

class KeyEventFlags {
  KeyEventFlags._();

  static const int none = 0;
  static const int down = 1 << 0;
  static const int extended = 1 << 1;
  static const int useScanCode = 1 << 2;
}

class ModifierMask {
  ModifierMask._();

  static const int none = 0;
  static const int ctrl = 1 << 0;
  static const int alt = 1 << 1;
  static const int shift = 1 << 2;
  static const int win = 1 << 3;
}

sealed class WireMessage {
  const WireMessage();
}

final class MouseAbsMessage extends WireMessage {
  final int x; // 0..65535
  final int y; // 0..65535
  final int buttonMask;
  final int sequence;

  const MouseAbsMessage({
    required this.x,
    required this.y,
    this.buttonMask = MouseButtonMask.none,
    required this.sequence,
  });
}

final class MouseRelMessage extends WireMessage {
  final int dx;
  final int dy;
  final int buttonMask;
  final int sequence;

  const MouseRelMessage({
    required this.dx,
    required this.dy,
    this.buttonMask = MouseButtonMask.none,
    required this.sequence,
  });
}

final class MouseButtonMessage extends WireMessage {
  final int button;
  final bool isDown;
  final int clicks;
  final int? x;
  final int? y;

  const MouseButtonMessage({
    required this.button,
    required this.isDown,
    this.clicks = 1,
    this.x,
    this.y,
  });
}

final class MouseWheelMessage extends WireMessage {
  final int dx;
  final int dy;

  const MouseWheelMessage({required this.dx, required this.dy});
}

final class KeyEventMessage extends WireMessage {
  final int virtualKey;
  final int scanCode;
  final bool isDown;
  final bool isExtended;
  final bool useScanCode;
  final int modifiers;

  const KeyEventMessage({
    required this.virtualKey,
    this.scanCode = 0,
    required this.isDown,
    this.isExtended = false,
    this.useScanCode = true,
    this.modifiers = ModifierMask.none,
  });
}

final class UnicodeTextMessage extends WireMessage {
  final String text;

  const UnicodeTextMessage(this.text);
}

final class ControlJsonMessage extends WireMessage {
  final String json;

  const ControlJsonMessage(this.json);
}

final class TelemetryMessage extends WireMessage {
  final int width;
  final int height;
  final int fps;
  final int lossPercentX10;
  final int bitrateKbps;
  final int rttMs;
  final int encodeTimeUsX10;
  final bool isHardwareEncoder;
  final bool isHevc;

  const TelemetryMessage({
    required this.width,
    required this.height,
    required this.fps,
    required this.lossPercentX10,
    required this.bitrateKbps,
    required this.rttMs,
    required this.encodeTimeUsX10,
    required this.isHardwareEncoder,
    required this.isHevc,
  });

  double get lossPercent => lossPercentX10 / 10.0;
}

typedef BinaryFrame = Uint8List;
