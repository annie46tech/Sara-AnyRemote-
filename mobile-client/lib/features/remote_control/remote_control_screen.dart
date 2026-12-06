import 'dart:async';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../core/protocol/wire_messages.dart';
import '../../core/protocol/windows_key_map.dart';
import '../../core/webrtc/remote_session_controller.dart';
import '../../core/webrtc/remote_session_state.dart';
import 'remote_touch_surface.dart';

class RemoteControlScreen extends ConsumerStatefulWidget {
  final String hostId;

  const RemoteControlScreen({super.key, required this.hostId});

  @override
  ConsumerState<RemoteControlScreen> createState() => _RemoteControlScreenState();
}

class _RemoteControlScreenState extends ConsumerState<RemoteControlScreen> with WidgetsBindingObserver {
  static const String _imeSentinel = '\u200B';

  final FocusNode _hardwareKeyFocus = FocusNode(debugLabel: 'remote-hw-keys');
  final FocusNode _imeFocus = FocusNode(debugLabel: 'remote-ime-focus');
  final TextEditingController _imeCtrl = TextEditingController(text: _imeSentinel);

  bool _hudExpanded = true;
  bool _shortcutBarVisible = false;
  bool _touchpadMode = true;
  bool _dragLock = false;
  bool _landscapeLocked = true;
  bool _imeActive = false;

  // Sticky modifier toggles
  bool _modCtrl = false;
  bool _modAlt = false;
  bool _modShift = false;
  bool _modWin = false;

  double _zoomScale = 1.0;
  Offset _panOffset = Offset.zero;
  late final RemoteSessionController _sessionCtrl;
  bool _resettingIme = false;

  @override
  void initState() {
    super.initState();
    _sessionCtrl = ref.read(remoteSessionProvider.notifier);
    WidgetsBinding.instance.addObserver(this);
    _imeCtrl.selection = const TextSelection.collapsed(offset: 1);
    _applyFullscreenAndOrientation();
  }

  Future<void> _applyFullscreenAndOrientation() async {
    await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    if (_landscapeLocked) {
      await SystemChrome.setPreferredOrientations([
        DeviceOrientation.landscapeLeft,
        DeviceOrientation.landscapeRight,
      ]);
    } else {
      await SystemChrome.setPreferredOrientations(DeviceOrientation.values);
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused || state == AppLifecycleState.inactive || state == AppLifecycleState.detached) {
      _releaseAllStickyModifiers(useCachedController: true);
      _sessionCtrl.releaseAllHeldKeys();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _releaseAllStickyModifiers(useCachedController: true, allowSetState: false);
    _hardwareKeyFocus.dispose();
    _imeFocus.dispose();
    _imeCtrl.dispose();
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    SystemChrome.setPreferredOrientations(DeviceOrientation.values);
    super.dispose();
  }

  int get _activeModifierMask {
    var m = ModifierMask.none;
    if (_modCtrl) m |= ModifierMask.ctrl;
    if (_modAlt) m |= ModifierMask.alt;
    if (_modShift) m |= ModifierMask.shift;
    if (_modWin) m |= ModifierMask.win;
    return m;
  }

  void _toggleModifier(String mod) {
    final ctrl = ref.read(remoteSessionProvider.notifier);
    setState(() {
      switch (mod) {
        case 'ctrl':
          _modCtrl = !_modCtrl;
          ctrl.sendKeyEvent(WindowsKeyMap.toKeyMessage(WindowsKeyMap.specCtrl, isDown: _modCtrl));
          break;
        case 'alt':
          _modAlt = !_modAlt;
          ctrl.sendKeyEvent(WindowsKeyMap.toKeyMessage(WindowsKeyMap.specAlt, isDown: _modAlt));
          break;
        case 'shift':
          _modShift = !_modShift;
          ctrl.sendKeyEvent(WindowsKeyMap.toKeyMessage(WindowsKeyMap.specShift, isDown: _modShift));
          break;
        case 'win':
          _modWin = !_modWin;
          ctrl.sendKeyEvent(WindowsKeyMap.toKeyMessage(WindowsKeyMap.specWin, isDown: _modWin));
          break;
      }
    });
  }

  void _releaseAllStickyModifiers({bool useCachedController = false, bool allowSetState = true}) {
    if (!_modCtrl && !_modAlt && !_modShift && !_modWin) return;
    final ctrl = useCachedController ? _sessionCtrl : ref.read(remoteSessionProvider.notifier);
    if (_modCtrl) ctrl.sendKeyEvent(WindowsKeyMap.toKeyMessage(WindowsKeyMap.specCtrl, isDown: false));
    if (_modAlt) ctrl.sendKeyEvent(WindowsKeyMap.toKeyMessage(WindowsKeyMap.specAlt, isDown: false));
    if (_modShift) ctrl.sendKeyEvent(WindowsKeyMap.toKeyMessage(WindowsKeyMap.specShift, isDown: false));
    if (_modWin) ctrl.sendKeyEvent(WindowsKeyMap.toKeyMessage(WindowsKeyMap.specWin, isDown: false));
    if (allowSetState && mounted) {
      setState(() {
        _modCtrl = false;
        _modAlt = false;
        _modShift = false;
        _modWin = false;
      });
    } else {
      _modCtrl = false;
      _modAlt = false;
      _modShift = false;
      _modWin = false;
    }
  }

  void _toggleKeyboard() {
    setState(() => _imeActive = !_imeActive);
    if (_imeActive) {
      _imeFocus.requestFocus();
    } else {
      _imeFocus.unfocus();
      _hardwareKeyFocus.requestFocus();
    }
  }

  void _onImeChanged(String val) {
    if (_resettingIme) return;
    final ctrl = ref.read(remoteSessionProvider.notifier);

    if (val.isEmpty) {
      // Backspace pressed on Android/iOS soft keyboard
      ctrl.tapKey(
        virtualKey: WindowsKeyMap.specBackspace.virtualKey,
        scanCode: WindowsKeyMap.specBackspace.scanCode,
        modifiers: _activeModifierMask,
      );
      _resetImeBuffer();
      return;
    }

    if (val.length > 1) {
      final typed = val.startsWith(_imeSentinel) ? val.substring(1) : val;
      if (typed.isNotEmpty) {
        if (_activeModifierMask != ModifierMask.none && typed.length == 1) {
          final spec = WindowsKeyMap.resolveAsciiChar(typed);
          if (spec != null) {
            ctrl.tapKey(
              virtualKey: spec.virtualKey,
              scanCode: spec.scanCode,
              isExtended: spec.isExtended,
              modifiers: _activeModifierMask,
            );
            _releaseAllStickyModifiers();
            _resetImeBuffer();
            return;
          }
        }
        ctrl.sendUnicodeText(typed);
      }
      _resetImeBuffer();
    }
  }

  void _resetImeBuffer() {
    _resettingIme = true;
    _imeCtrl.value = const TextEditingValue(
      text: _imeSentinel,
      selection: TextSelection.collapsed(offset: 1),
    );
    _resettingIme = false;
  }

  KeyEventResult _handleHardwareKeyEvent(FocusNode node, KeyEvent event) {
    final spec = WindowsKeyMap.resolveLogicalKey(event.logicalKey);
    if (spec == null) return KeyEventResult.ignored;

    // When Android/iOS soft IME is focused, let TextField.onChanged handle printable text
    // keys so spurious KeyUp events for typed letters/digits aren't emitted alongside UnicodeText.
    if (_imeFocus.hasFocus) {
      final isPrintableRange = (spec.virtualKey >= 0x30 && spec.virtualKey <= 0x5A);
      if (isPrintableRange || (event.character != null && event.character!.isNotEmpty)) {
        return KeyEventResult.ignored;
      }
    }

    final ctrl = ref.read(remoteSessionProvider.notifier);
    if (event is KeyDownEvent) {
      ctrl.sendKeyEvent(WindowsKeyMap.toKeyMessage(spec, isDown: true, modifiers: _activeModifierMask));
      return KeyEventResult.handled;
    } else if (event is KeyUpEvent) {
      ctrl.sendKeyEvent(WindowsKeyMap.toKeyMessage(spec, isDown: false, modifiers: _activeModifierMask));
      return KeyEventResult.handled;
    }
    return KeyEventResult.ignored;
  }

  Future<void> _showClipboardDialog(RemoteSessionController ctrl) async {
    final txtCtrl = TextEditingController();
    final text = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Send Text to Windows Clipboard'),
        content: TextField(
          controller: txtCtrl,
          maxLines: 3,
          decoration: const InputDecoration(hintText: 'Paste or type text to copy to PC...'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, txtCtrl.text), child: const Text('Send')),
        ],
      ),
    );
    if (text != null && text.isNotEmpty) {
      ctrl.sendClipboardText(text);
    }
  }

  Future<void> _disconnectAndExit() async {
    _releaseAllStickyModifiers();
    await ref.read(remoteSessionProvider.notifier).disconnect();
    if (mounted) context.go('/');
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(remoteSessionProvider);
    final ctrl = ref.read(remoteSessionProvider.notifier);

    ref.listen<RemoteSessionState>(remoteSessionProvider, (prev, next) {
      final clip = next.lastReceivedClipboard;
      if (clip != null && clip != prev?.lastReceivedClipboard && mounted) {
        Clipboard.setData(ClipboardData(text: clip));
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Clipboard copied from Windows PC'), duration: Duration(seconds: 2)),
        );
      }
    });

    final statusDotColor = switch (session.phase) {
      SessionPhase.live => AppColors.success,
      SessionPhase.reconnecting => AppColors.warning,
      SessionPhase.error || SessionPhase.disconnected => AppColors.danger,
      _ => Colors.white70,
    };

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        _releaseAllStickyModifiers();
        ctrl.releaseAllHeldKeys();
        Navigator.of(context).pop();
      },
      child: Focus(
        focusNode: _hardwareKeyFocus,
        autofocus: true,
        onKeyEvent: _handleHardwareKeyEvent,
        child: Scaffold(
          backgroundColor: Colors.black,
          resizeToAvoidBottomInset: true,
          body: Stack(
            children: [
              // Hidden 1x1 IME input target for Android/iOS soft keyboards
              Positioned(
                left: -200,
                top: 0,
                width: 100,
                height: 40,
                child: Opacity(
                  opacity: 0,
                  child: TextField(
                    focusNode: _imeFocus,
                    controller: _imeCtrl,
                    autocorrect: false,
                    enableSuggestions: false,
                    textInputAction: TextInputAction.send,
                    onChanged: _onImeChanged,
                    onSubmitted: (_) {
                      ctrl.tapKey(
                        virtualKey: WindowsKeyMap.specEnter.virtualKey,
                        scanCode: WindowsKeyMap.specEnter.scanCode,
                        modifiers: _activeModifierMask,
                      );
                      _resetImeBuffer();
                      _imeFocus.requestFocus();
                    },
                  ),
                ),
              ),

              // Fullscreen Desktop Video & Touch Surface
              Positioned.fill(
                child: RemoteTouchSurface(
                  renderer: ctrl.renderer,
                  videoWidth: session.width,
                  videoHeight: session.height,
                  touchpadMode: _touchpadMode,
                  dragLock: _dragLock,
                  zoomScale: _zoomScale,
                  panOffset: _panOffset,
                  onTransformChanged: (t) => setState(() {
                    _zoomScale = t.scale;
                    _panOffset = t.pan;
                  }),
                  onMouseAbs: (x, y, mask) => ctrl.sendMouseAbs(x, y, buttonMask: mask),
                  onMouseRel: (dx, dy, mask) => ctrl.sendMouseRel(dx, dy, buttonMask: mask),
                  onMouseButton: (btn, down, clicks, x, y) => ctrl.sendMouseButton(
                    button: btn,
                    isDown: down,
                    clicks: clicks,
                    x: x,
                    y: y,
                  ),
                  onMouseWheel: (dx, dy) => ctrl.sendMouseWheel(dx: dx, dy: dy),
                ),
              ),

              if (!session.hasVideoTrack || session.phase == SessionPhase.reconnecting)
                Center(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
                    decoration: BoxDecoration(
                      color: Colors.black.withValues(alpha: 0.78),
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const CircularProgressIndicator(color: AppColors.primaryDark),
                        const SizedBox(height: 12),
                        Text(
                          session.statusText,
                          style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600),
                        ),
                      ],
                    ),
                  ),
                ),

              // Top Minimal Floating HUD Pill
              SafeArea(
                child: Align(
                  alignment: Alignment.topCenter,
                  child: Padding(
                    padding: const EdgeInsets.only(top: 8, left: 12, right: 12),
                    child: _hudExpanded
                        ? _FloatingTopBar(
                            statusDotColor: statusDotColor,
                            statsLabel: '${session.width}×${session.height} • ${session.effectiveFps}fps • ${session.rttMs}ms',
                            touchpadMode: _touchpadMode,
                            dragLock: _dragLock,
                            keyboardActive: _imeActive,
                            shortcutsVisible: _shortcutBarVisible,
                            zoomScale: _zoomScale,
                            onToggleTouchpad: () => setState(() => _touchpadMode = !_touchpadMode),
                            onToggleDragLock: () => setState(() => _dragLock = !_dragLock),
                            onToggleKeyboard: _toggleKeyboard,
                            onToggleShortcuts: () => setState(() => _shortcutBarVisible = !_shortcutBarVisible),
                            onResetZoom: () => setState(() {
                              _zoomScale = 1.0;
                              _panOffset = Offset.zero;
                            }),
                            onRotate: () {
                              setState(() => _landscapeLocked = !_landscapeLocked);
                              _applyFullscreenAndOrientation();
                            },
                            onClipboard: () => _showClipboardDialog(ctrl),
                            onMinimize: () => setState(() => _hudExpanded = false),
                            onDisconnect: _disconnectAndExit,
                          )
                        : Align(
                            alignment: Alignment.topRight,
                            child: InkWell(
                              borderRadius: BorderRadius.circular(999),
                              onTap: () => setState(() => _hudExpanded = true),
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                                decoration: BoxDecoration(
                                  color: Colors.black.withValues(alpha: 0.65),
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(color: Colors.white24),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Container(
                                      width: 8,
                                      height: 8,
                                      decoration: BoxDecoration(color: statusDotColor, shape: BoxShape.circle),
                                    ),
                                    const SizedBox(width: 6),
                                    const Icon(Icons.tune_rounded, color: Colors.white, size: 17),
                                  ],
                                ),
                              ),
                            ),
                          ),
                  ),
                ),
              ),

              // Compact Bottom Shortcut Keys & Virtual Mouse Strip
              if (_shortcutBarVisible || _imeActive)
                SafeArea(
                  child: Align(
                    alignment: Alignment.bottomCenter,
                    child: Container(
                      margin: const EdgeInsets.fromLTRB(12, 0, 12, 10),
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        color: const Color(0xFF0E1420).withValues(alpha: 0.90),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: Colors.white12),
                      ),
                      child: SingleChildScrollView(
                        scrollDirection: Axis.horizontal,
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            _ModChip(label: 'Ctrl', active: _modCtrl, onTap: () => _toggleModifier('ctrl')),
                            _ModChip(label: 'Alt', active: _modAlt, onTap: () => _toggleModifier('alt')),
                            _ModChip(label: 'Shift', active: _modShift, onTap: () => _toggleModifier('shift')),
                            _ModChip(label: 'Win', active: _modWin, onTap: () => _toggleModifier('win')),
                            const _Divider(),
                            _TapKeyChip(
                              label: 'Esc',
                              onTap: () {
                                ctrl.tapKey(
                                  virtualKey: WindowsKeyMap.specEsc.virtualKey,
                                  scanCode: WindowsKeyMap.specEsc.scanCode,
                                  modifiers: _activeModifierMask,
                                );
                                _releaseAllStickyModifiers();
                              },
                            ),
                            _TapKeyChip(
                              label: 'Tab',
                              onTap: () {
                                ctrl.tapKey(
                                  virtualKey: WindowsKeyMap.specTab.virtualKey,
                                  scanCode: WindowsKeyMap.specTab.scanCode,
                                  modifiers: _activeModifierMask,
                                );
                                _releaseAllStickyModifiers();
                              },
                            ),
                            _TapKeyChip(
                              label: 'Del',
                              onTap: () {
                                ctrl.tapKey(
                                  virtualKey: WindowsKeyMap.specDelete.virtualKey,
                                  scanCode: WindowsKeyMap.specDelete.scanCode,
                                  isExtended: true,
                                  modifiers: _activeModifierMask,
                                );
                                _releaseAllStickyModifiers();
                              },
                            ),
                            const _Divider(),
                            _TapKeyChip(
                              label: 'L-Click',
                              onTap: () => ctrl.sendMouseClick(button: RemoteMouseButton.left),
                            ),
                            _TapKeyChip(
                              label: 'R-Click',
                              onTap: () => ctrl.sendMouseClick(button: RemoteMouseButton.right),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _FloatingTopBar extends StatelessWidget {
  final Color statusDotColor;
  final String statsLabel;
  final bool touchpadMode;
  final bool dragLock;
  final bool keyboardActive;
  final bool shortcutsVisible;
  final double zoomScale;
  final VoidCallback onToggleTouchpad;
  final VoidCallback onToggleDragLock;
  final VoidCallback onToggleKeyboard;
  final VoidCallback onToggleShortcuts;
  final VoidCallback onResetZoom;
  final VoidCallback onRotate;
  final VoidCallback onClipboard;
  final VoidCallback onMinimize;
  final VoidCallback onDisconnect;

  const _FloatingTopBar({
    required this.statusDotColor,
    required this.statsLabel,
    required this.touchpadMode,
    required this.dragLock,
    required this.keyboardActive,
    required this.shortcutsVisible,
    required this.zoomScale,
    required this.onToggleTouchpad,
    required this.onToggleDragLock,
    required this.onToggleKeyboard,
    required this.onToggleShortcuts,
    required this.onResetZoom,
    required this.onRotate,
    required this.onClipboard,
    required this.onMinimize,
    required this.onDisconnect,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: const Color(0xFF0E1420).withValues(alpha: 0.84),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: Colors.white12),
      ),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 8,
              height: 8,
              decoration: BoxDecoration(color: statusDotColor, shape: BoxShape.circle),
            ),
            const SizedBox(width: 7),
            Text(
              statsLabel,
              style: const TextStyle(color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.w600),
            ),
            const SizedBox(width: 8),
            _HudButton(
              icon: touchpadMode ? Icons.touch_app_rounded : Icons.ads_click_rounded,
              tooltip: touchpadMode ? 'Touchpad Mode (tap to switch to Direct)' : 'Direct Touch Mode',
              active: touchpadMode,
              onTap: onToggleTouchpad,
            ),
            _HudButton(
              icon: Icons.drag_indicator_rounded,
              tooltip: 'Drag Lock',
              active: dragLock,
              onTap: onToggleDragLock,
            ),
            _HudButton(
              icon: Icons.keyboard_rounded,
              tooltip: 'Virtual Keyboard',
              active: keyboardActive,
              onTap: onToggleKeyboard,
            ),
            _HudButton(
              icon: Icons.keyboard_command_key_rounded,
              tooltip: 'Ctrl / Alt / Win / Esc Keys',
              active: shortcutsVisible,
              onTap: onToggleShortcuts,
            ),
            if (zoomScale > 1.05)
              _HudButton(
                icon: Icons.zoom_out_map_rounded,
                tooltip: 'Reset Zoom',
                active: true,
                onTap: onResetZoom,
              ),
            _HudButton(
              icon: Icons.screen_rotation_rounded,
              tooltip: 'Toggle Orientation Lock',
              onTap: onRotate,
            ),
            _HudButton(
              icon: Icons.content_paste_go_rounded,
              tooltip: 'Send Text to PC Clipboard',
              onTap: onClipboard,
            ),
            _HudButton(
              icon: Icons.keyboard_arrow_up_rounded,
              tooltip: 'Hide Toolbar',
              onTap: onMinimize,
            ),
            const SizedBox(width: 4),
            IconButton(
              visualDensity: VisualDensity.compact,
              tooltip: 'Disconnect Session',
              icon: const Icon(Icons.call_end_rounded, color: AppColors.danger, size: 20),
              onPressed: onDisconnect,
            ),
          ],
        ),
      ),
    );
  }
}

class _HudButton extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final bool active;
  final VoidCallback onTap;

  const _HudButton({
    required this.icon,
    required this.tooltip,
    this.active = false,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: InkWell(
        borderRadius: BorderRadius.circular(999),
        onTap: onTap,
        child: Container(
          margin: const EdgeInsets.symmetric(horizontal: 2),
          padding: const EdgeInsets.all(7),
          decoration: BoxDecoration(
            color: active ? AppColors.primaryDark.withValues(alpha: 0.25) : Colors.transparent,
            borderRadius: BorderRadius.circular(999),
          ),
          child: Icon(
            icon,
            size: 18,
            color: active ? AppColors.primaryDark : Colors.white.withValues(alpha: 0.88),
          ),
        ),
      ),
    );
  }
}

class _ModChip extends StatelessWidget {
  final String label;
  final bool active;
  final VoidCallback onTap;

  const _ModChip({required this.label, required this.active, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 3),
      child: InkWell(
        borderRadius: BorderRadius.circular(8),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
          decoration: BoxDecoration(
            color: active ? AppColors.primaryDark : Colors.white.withValues(alpha: 0.1),
            borderRadius: BorderRadius.circular(8),
          ),
          child: Text(
            label,
            style: TextStyle(
              color: active ? const Color(0xFF04222B) : Colors.white,
              fontWeight: FontWeight.w700,
              fontSize: 12.5,
            ),
          ),
        ),
      ),
    );
  }
}

class _TapKeyChip extends StatelessWidget {
  final String label;
  final VoidCallback onTap;

  const _TapKeyChip({required this.label, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 3),
      child: InkWell(
        borderRadius: BorderRadius.circular(8),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          decoration: BoxDecoration(
            color: Colors.white.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(8),
          ),
          child: Text(
            label,
            style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600, fontSize: 12.5),
          ),
        ),
      ),
    );
  }
}

class _Divider extends StatelessWidget {
  const _Divider();

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 1,
      height: 20,
      margin: const EdgeInsets.symmetric(horizontal: 6),
      color: Colors.white24,
    );
  }
}
