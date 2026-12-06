import 'package:flutter/services.dart';
import '../protocol/wire_messages.dart';

class WindowsKeySpec {
  final int virtualKey;
  final int scanCode;
  final bool isExtended;

  const WindowsKeySpec(this.virtualKey, this.scanCode, {this.isExtended = false});
}

/// Maps Flutter [LogicalKeyboardKey] (virtual/Bluetooth keyboard + toolbar shortcut buttons)
/// to Win32 Virtual-Key codes and Set-1 hardware scan codes understood by Win32InputInjector.cs.
class WindowsKeyMap {
  WindowsKeyMap._();

  // Named shortcut virtual keys for quick floating toolbar buttons
  static const int vkCtrl = 0x11;
  static const int vkAlt = 0x12;
  static const int vkShift = 0x10;
  static const int vkLWin = 0x5B;
  static const int vkEscape = 0x1B;
  static const int vkTab = 0x09;
  static const int vkBack = 0x08;
  static const int vkReturn = 0x0D;
  static const int vkSpace = 0x20;
  static const int vkDelete = 0x2E;

  static const WindowsKeySpec specCtrl = WindowsKeySpec(0x11, 0x1D);
  static const WindowsKeySpec specAlt = WindowsKeySpec(0x12, 0x38);
  static const WindowsKeySpec specShift = WindowsKeySpec(0x10, 0x2A);
  static const WindowsKeySpec specWin = WindowsKeySpec(0x5B, 0x5B, isExtended: true);
  static const WindowsKeySpec specEsc = WindowsKeySpec(0x1B, 0x01);
  static const WindowsKeySpec specTab = WindowsKeySpec(0x09, 0x0F);
  static const WindowsKeySpec specBackspace = WindowsKeySpec(0x08, 0x0E);
  static const WindowsKeySpec specEnter = WindowsKeySpec(0x0D, 0x1C);
  static const WindowsKeySpec specDelete = WindowsKeySpec(0x2E, 0x53, isExtended: true);

  static final Map<LogicalKeyboardKey, WindowsKeySpec> _logicalMap = {
    LogicalKeyboardKey.escape: specEsc,
    LogicalKeyboardKey.tab: specTab,
    LogicalKeyboardKey.backspace: specBackspace,
    LogicalKeyboardKey.enter: specEnter,
    LogicalKeyboardKey.numpadEnter: const WindowsKeySpec(0x0D, 0x1C, isExtended: true),
    LogicalKeyboardKey.space: const WindowsKeySpec(0x20, 0x39),
    LogicalKeyboardKey.delete: specDelete,
    LogicalKeyboardKey.insert: const WindowsKeySpec(0x2D, 0x52, isExtended: true),
    LogicalKeyboardKey.home: const WindowsKeySpec(0x24, 0x47, isExtended: true),
    LogicalKeyboardKey.end: const WindowsKeySpec(0x23, 0x4F, isExtended: true),
    LogicalKeyboardKey.pageUp: const WindowsKeySpec(0x21, 0x49, isExtended: true),
    LogicalKeyboardKey.pageDown: const WindowsKeySpec(0x22, 0x51, isExtended: true),
    LogicalKeyboardKey.arrowUp: const WindowsKeySpec(0x26, 0x48, isExtended: true),
    LogicalKeyboardKey.arrowDown: const WindowsKeySpec(0x28, 0x50, isExtended: true),
    LogicalKeyboardKey.arrowLeft: const WindowsKeySpec(0x25, 0x4B, isExtended: true),
    LogicalKeyboardKey.arrowRight: const WindowsKeySpec(0x27, 0x4D, isExtended: true),
    LogicalKeyboardKey.controlLeft: specCtrl,
    LogicalKeyboardKey.controlRight: const WindowsKeySpec(0x11, 0x1D, isExtended: true),
    LogicalKeyboardKey.altLeft: specAlt,
    LogicalKeyboardKey.altRight: const WindowsKeySpec(0x12, 0x38, isExtended: true),
    LogicalKeyboardKey.shiftLeft: specShift,
    LogicalKeyboardKey.shiftRight: const WindowsKeySpec(0x10, 0x36),
    LogicalKeyboardKey.metaLeft: specWin,
    LogicalKeyboardKey.metaRight: const WindowsKeySpec(0x5C, 0x5C, isExtended: true),
    LogicalKeyboardKey.f1: const WindowsKeySpec(0x70, 0x3B),
    LogicalKeyboardKey.f2: const WindowsKeySpec(0x71, 0x3C),
    LogicalKeyboardKey.f3: const WindowsKeySpec(0x72, 0x3D),
    LogicalKeyboardKey.f4: const WindowsKeySpec(0x73, 0x3E),
    LogicalKeyboardKey.f5: const WindowsKeySpec(0x74, 0x3F),
    LogicalKeyboardKey.f6: const WindowsKeySpec(0x75, 0x40),
    LogicalKeyboardKey.f7: const WindowsKeySpec(0x76, 0x41),
    LogicalKeyboardKey.f8: const WindowsKeySpec(0x77, 0x42),
    LogicalKeyboardKey.f9: const WindowsKeySpec(0x78, 0x43),
    LogicalKeyboardKey.f10: const WindowsKeySpec(0x79, 0x44),
    LogicalKeyboardKey.f11: const WindowsKeySpec(0x7A, 0x57),
    LogicalKeyboardKey.f12: const WindowsKeySpec(0x7B, 0x58),
    LogicalKeyboardKey.keyA: const WindowsKeySpec(0x41, 0x1E),
    LogicalKeyboardKey.keyB: const WindowsKeySpec(0x42, 0x30),
    LogicalKeyboardKey.keyC: const WindowsKeySpec(0x43, 0x2E),
    LogicalKeyboardKey.keyD: const WindowsKeySpec(0x44, 0x20),
    LogicalKeyboardKey.keyE: const WindowsKeySpec(0x45, 0x12),
    LogicalKeyboardKey.keyF: const WindowsKeySpec(0x46, 0x21),
    LogicalKeyboardKey.keyG: const WindowsKeySpec(0x47, 0x22),
    LogicalKeyboardKey.keyH: const WindowsKeySpec(0x48, 0x23),
    LogicalKeyboardKey.keyI: const WindowsKeySpec(0x49, 0x17),
    LogicalKeyboardKey.keyJ: const WindowsKeySpec(0x4A, 0x24),
    LogicalKeyboardKey.keyK: const WindowsKeySpec(0x4B, 0x25),
    LogicalKeyboardKey.keyL: const WindowsKeySpec(0x4C, 0x26),
    LogicalKeyboardKey.keyM: const WindowsKeySpec(0x4D, 0x32),
    LogicalKeyboardKey.keyN: const WindowsKeySpec(0x4E, 0x31),
    LogicalKeyboardKey.keyO: const WindowsKeySpec(0x4F, 0x18),
    LogicalKeyboardKey.keyP: const WindowsKeySpec(0x50, 0x19),
    LogicalKeyboardKey.keyQ: const WindowsKeySpec(0x51, 0x10),
    LogicalKeyboardKey.keyR: const WindowsKeySpec(0x52, 0x13),
    LogicalKeyboardKey.keyS: const WindowsKeySpec(0x53, 0x1F),
    LogicalKeyboardKey.keyT: const WindowsKeySpec(0x54, 0x14),
    LogicalKeyboardKey.keyU: const WindowsKeySpec(0x55, 0x16),
    LogicalKeyboardKey.keyV: const WindowsKeySpec(0x56, 0x2F),
    LogicalKeyboardKey.keyW: const WindowsKeySpec(0x57, 0x11),
    LogicalKeyboardKey.keyX: const WindowsKeySpec(0x58, 0x2D),
    LogicalKeyboardKey.keyY: const WindowsKeySpec(0x59, 0x15),
    LogicalKeyboardKey.keyZ: const WindowsKeySpec(0x5A, 0x2C),
    LogicalKeyboardKey.digit0: const WindowsKeySpec(0x30, 0x0B),
    LogicalKeyboardKey.digit1: const WindowsKeySpec(0x31, 0x02),
    LogicalKeyboardKey.digit2: const WindowsKeySpec(0x32, 0x03),
    LogicalKeyboardKey.digit3: const WindowsKeySpec(0x33, 0x04),
    LogicalKeyboardKey.digit4: const WindowsKeySpec(0x34, 0x05),
    LogicalKeyboardKey.digit5: const WindowsKeySpec(0x35, 0x06),
    LogicalKeyboardKey.digit6: const WindowsKeySpec(0x36, 0x07),
    LogicalKeyboardKey.digit7: const WindowsKeySpec(0x37, 0x08),
    LogicalKeyboardKey.digit8: const WindowsKeySpec(0x38, 0x09),
    LogicalKeyboardKey.digit9: const WindowsKeySpec(0x39, 0x0A),
  };

  static WindowsKeySpec? resolveLogicalKey(LogicalKeyboardKey key) => _logicalMap[key];

  static WindowsKeySpec? resolveAsciiChar(String ch) {
    if (ch.length != 1) return null;
    final cu = ch.toUpperCase().codeUnitAt(0);
    if (cu >= 0x41 && cu <= 0x5A) {
      // Lookup corresponding A-Z scan code cleanly via logical key ID offset
      const azScan = [
        0x1E, 0x30, 0x2E, 0x20, 0x12, 0x21, 0x22, 0x23, 0x17, 0x24, 0x25, 0x26, 0x32,
        0x31, 0x18, 0x19, 0x10, 0x13, 0x1F, 0x14, 0x16, 0x2F, 0x11, 0x2D, 0x15, 0x2C,
      ];
      return WindowsKeySpec(cu, azScan[cu - 0x41]);
    }
    if (cu >= 0x30 && cu <= 0x39) {
      const numScan = [0x0B, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0A];
      return WindowsKeySpec(cu, numScan[cu - 0x30]);
    }
    return null;
  }

  static KeyEventMessage toKeyMessage(
    WindowsKeySpec spec, {
    required bool isDown,
    int modifiers = ModifierMask.none,
  }) {
    return KeyEventMessage(
      virtualKey: spec.virtualKey,
      scanCode: spec.scanCode,
      isDown: isDown,
      isExtended: spec.isExtended,
      useScanCode: true,
      modifiers: modifiers,
    );
  }
}
