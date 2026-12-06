import 'dart:async';
import 'dart:ui';
import 'package:flutter/gestures.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import '../../core/protocol/wire_messages.dart';
import 'touch_coordinate_mapper.dart';

class RemoteTouchSurface extends StatefulWidget {
  final RTCVideoRenderer renderer;
  final int videoWidth;
  final int videoHeight;
  final bool touchpadMode;
  final bool dragLock;
  final double zoomScale;
  final Offset panOffset;
  final ValueChanged<({double scale, Offset pan})> onTransformChanged;
  final void Function(int x, int y, int buttonMask) onMouseAbs;
  final void Function(int dx, int dy, int buttonMask) onMouseRel;
  final void Function(int button, bool isDown, int clicks, int? x, int? y) onMouseButton;
  final void Function(int dx, int dy) onMouseWheel;

  const RemoteTouchSurface({
    super.key,
    required this.renderer,
    required this.videoWidth,
    required this.videoHeight,
    required this.touchpadMode,
    required this.dragLock,
    required this.zoomScale,
    required this.panOffset,
    required this.onTransformChanged,
    required this.onMouseAbs,
    required this.onMouseRel,
    required this.onMouseButton,
    required this.onMouseWheel,
  });

  @override
  State<RemoteTouchSurface> createState() => _RemoteTouchSurfaceState();
}

class _RemoteTouchSurfaceState extends State<RemoteTouchSurface> {
  final Map<int, Offset> _pointers = {};
  Offset? _downPos;
  Timer? _longPressTimer;
  bool _movedPastSlop = false;
  bool _longPressFired = false;
  bool _dragButtonHeld = false;
  DateTime? _lastTapTime;
  Offset? _lastTapViewportPos;
  ({int x, int y})? _lastTapMapped;

  // Multi-touch state
  double _startPinchDist = 0;
  double _startScale = 1.0;
  Offset _startPan = Offset.zero;
  Offset _startMid = Offset.zero;
  Offset _prevMid = Offset.zero;
  bool _pinchZoomActive = false;

  @override
  void dispose() {
    _longPressTimer?.cancel();
    super.dispose();
  }

  Size get _viewportSize {
    final rb = context.findRenderObject() as RenderBox?;
    return rb?.size ?? MediaQuery.sizeOf(context);
  }

  ({int x, int y}) _mapPoint(Offset localPos) {
    return TouchCoordinateMapper.mapViewportPointToNormalized(
      localPosition: localPos,
      viewportSize: _viewportSize,
      videoWidth: widget.videoWidth,
      videoHeight: widget.videoHeight,
      scale: widget.zoomScale,
      panOffset: widget.panOffset,
    );
  }

  void _onPointerDown(PointerDownEvent event) {
    // Handle external Bluetooth hardware mouse directly
    if (event.kind == PointerDeviceKind.mouse) {
      final mapped = _mapPoint(event.localPosition);
      final btn = _pointerButtonToRemote(event.buttons);
      widget.onMouseButton(btn, true, 1, mapped.x, mapped.y);
      return;
    }

    _pointers[event.pointer] = event.localPosition;

    if (_pointers.length == 1) {
      _downPos = event.localPosition;
      _movedPastSlop = false;
      _longPressFired = false;
      _pinchZoomActive = false;

      _longPressTimer?.cancel();
      _longPressTimer = Timer(const Duration(milliseconds: 500), () {
        if (!mounted || _pointers.length != 1 || _movedPastSlop) return;
        _longPressFired = true;
        HapticFeedback.mediumImpact();
        if (widget.touchpadMode) {
          widget.onMouseButton(RemoteMouseButton.right, true, 1, null, null);
          widget.onMouseButton(RemoteMouseButton.right, false, 1, null, null);
        } else {
          final mapped = _mapPoint(event.localPosition);
          widget.onMouseButton(RemoteMouseButton.right, true, 1, mapped.x, mapped.y);
          widget.onMouseButton(RemoteMouseButton.right, false, 1, mapped.x, mapped.y);
        }
      });
    } else if (_pointers.length == 2) {
      _longPressTimer?.cancel();
      if (_dragButtonHeld) {
        _dragButtonHeld = false;
        widget.onMouseButton(RemoteMouseButton.left, false, 1, null, null);
      }

      final pts = _pointers.values.toList();
      _startPinchDist = (pts[0] - pts[1]).distance;
      _startScale = widget.zoomScale;
      _startPan = widget.panOffset;
      _startMid = (pts[0] + pts[1]) / 2.0;
      _prevMid = _startMid;
      _pinchZoomActive = widget.zoomScale > 1.03;
    }
  }

  void _onPointerMove(PointerMoveEvent event) {
    if (event.kind == PointerDeviceKind.mouse) {
      final mapped = _mapPoint(event.localPosition);
      widget.onMouseAbs(mapped.x, mapped.y, _eventButtonsMask(event.buttons));
      return;
    }

    final prev = _pointers[event.pointer];
    if (prev == null) return;
    _pointers[event.pointer] = event.localPosition;

    if (_pointers.length == 1 && !_longPressFired) {
      final delta = event.localPosition - prev;
      final totalDist = _downPos == null ? 0.0 : (event.localPosition - _downPos!).distance;
      if (totalDist > 8.0) {
        _movedPastSlop = true;
        _longPressTimer?.cancel();
      }

      if (_movedPastSlop) {
        if (widget.touchpadMode) {
          final dx = (delta.dx * 1.45).round();
          final dy = (delta.dy * 1.45).round();
          if (dx != 0 || dy != 0) {
            final mask = widget.dragLock ? MouseButtonMask.left : MouseButtonMask.none;
            if (widget.dragLock && !_dragButtonHeld) {
              _dragButtonHeld = true;
              widget.onMouseButton(RemoteMouseButton.left, true, 1, null, null);
            }
            widget.onMouseRel(dx, dy, mask);
          }
        } else {
          final mapped = _mapPoint(event.localPosition);
          if (widget.dragLock && !_dragButtonHeld) {
            _dragButtonHeld = true;
            widget.onMouseButton(RemoteMouseButton.left, true, 1, mapped.x, mapped.y);
          }
          widget.onMouseAbs(mapped.x, mapped.y, widget.dragLock ? MouseButtonMask.left : MouseButtonMask.none);
        }
      }
      return;
    }

    if (_pointers.length == 2) {
      final pts = _pointers.values.toList();
      final curDist = (pts[0] - pts[1]).distance;
      final curMid = (pts[0] + pts[1]) / 2.0;
      final ratio = _startPinchDist > 12.0 ? (curDist / _startPinchDist) : 1.0;

      if (!_pinchZoomActive && (ratio - 1.0).abs() > 0.14) {
        _pinchZoomActive = true;
      }

      if (_pinchZoomActive) {
        final nextScale = (_startScale * ratio).clamp(1.0, 4.0);
        // Anchor zoom around initial midpoint
        final contentMid = (_startMid - _startPan) / _startScale;
        final rawPan = curMid - contentMid * nextScale;
        final clampedPan = TouchCoordinateMapper.clampPanOffset(
          rawPan: rawPan,
          viewportSize: _viewportSize,
          scale: nextScale,
        );
        widget.onTransformChanged((scale: nextScale, pan: clampedPan));
      } else {
        // Two-finger parallel scroll gesture
        final scrollDelta = curMid - _prevMid;
        final wDx = (scrollDelta.dx * 2.5).round();
        final wDy = (scrollDelta.dy * 6.0).round();
        if (wDx.abs() >= 2 || wDy.abs() >= 2) {
          widget.onMouseWheel(wDx, wDy);
        }
      }
      _prevMid = curMid;
    }
  }

  void _onPointerUp(PointerUpEvent event) {
    if (event.kind == PointerDeviceKind.mouse) {
      final mapped = _mapPoint(event.localPosition);
      widget.onMouseButton(RemoteMouseButton.left, false, 1, mapped.x, mapped.y);
      return;
    }

    _pointers.remove(event.pointer);
    _longPressTimer?.cancel();

    if (_dragButtonHeld && _pointers.isEmpty) {
      _dragButtonHeld = false;
      widget.onMouseButton(RemoteMouseButton.left, false, 1, null, null);
      return;
    }

    if (_pointers.isEmpty && !_movedPastSlop && !_longPressFired && !_pinchZoomActive) {
      final now = DateTime.now();
      final isDoubleTap = _lastTapTime != null &&
          now.difference(_lastTapTime!).inMilliseconds < 320 &&
          _lastTapViewportPos != null &&
          (event.localPosition - _lastTapViewportPos!).distance < 28.0;

      if (widget.touchpadMode) {
        widget.onMouseButton(RemoteMouseButton.left, true, isDoubleTap ? 2 : 1, null, null);
        widget.onMouseButton(RemoteMouseButton.left, false, isDoubleTap ? 2 : 1, null, null);
        _lastTapTime = isDoubleTap ? null : now;
        _lastTapViewportPos = event.localPosition;
        _lastTapMapped = null;
      } else {
        final mapped = (isDoubleTap && _lastTapMapped != null) ? _lastTapMapped! : _mapPoint(event.localPosition);
        widget.onMouseAbs(mapped.x, mapped.y, MouseButtonMask.none);
        widget.onMouseButton(RemoteMouseButton.left, true, isDoubleTap ? 2 : 1, mapped.x, mapped.y);
        widget.onMouseButton(RemoteMouseButton.left, false, isDoubleTap ? 2 : 1, mapped.x, mapped.y);
        _lastTapTime = isDoubleTap ? null : now;
        _lastTapViewportPos = event.localPosition;
        _lastTapMapped = mapped;
      }
    }
  }

  void _onPointerCancel(PointerCancelEvent event) {
    _pointers.remove(event.pointer);
    _longPressTimer?.cancel();
    if (_dragButtonHeld) {
      _dragButtonHeld = false;
      widget.onMouseButton(RemoteMouseButton.left, false, 1, null, null);
    }
  }

  void _onPointerHover(PointerHoverEvent event) {
    if (event.kind != PointerDeviceKind.mouse) return;
    final mapped = _mapPoint(event.localPosition);
    widget.onMouseAbs(mapped.x, mapped.y, MouseButtonMask.none);
  }

  void _onPointerSignal(PointerSignalEvent event) {
    if (event is PointerScrollEvent) {
      final dy = (-event.scrollDelta.dy * 3.0).round();
      final dx = (event.scrollDelta.dx * 3.0).round();
      if (dx != 0 || dy != 0) {
        widget.onMouseWheel(dx, dy);
      }
    }
  }

  static int _pointerButtonToRemote(int buttons) {
    if ((buttons & kSecondaryMouseButton) != 0) return RemoteMouseButton.right;
    if ((buttons & kMiddleMouseButton) != 0) return RemoteMouseButton.middle;
    return RemoteMouseButton.left;
  }

  static int _eventButtonsMask(int buttons) {
    var mask = MouseButtonMask.none;
    if ((buttons & kPrimaryMouseButton) != 0) mask |= MouseButtonMask.left;
    if ((buttons & kSecondaryMouseButton) != 0) mask |= MouseButtonMask.right;
    if ((buttons & kMiddleMouseButton) != 0) mask |= MouseButtonMask.middle;
    return mask;
  }

  @override
  Widget build(BuildContext context) {
    final matrix = Matrix4.identity()
      ..translateByDouble(widget.panOffset.dx, widget.panOffset.dy, 0, 1)
      ..scaleByDouble(widget.zoomScale, widget.zoomScale, 1, 1);

    return Listener(
      behavior: HitTestBehavior.opaque,
      onPointerDown: _onPointerDown,
      onPointerMove: _onPointerMove,
      onPointerUp: _onPointerUp,
      onPointerCancel: _onPointerCancel,
      onPointerHover: _onPointerHover,
      onPointerSignal: _onPointerSignal,
      child: Container(
        color: Colors.black,
        width: double.infinity,
        height: double.infinity,
        child: Transform(
          transform: matrix,
          alignment: Alignment.topLeft,
          child: RTCVideoView(
            widget.renderer,
            objectFit: RTCVideoViewObjectFit.RTCVideoViewObjectFitContain,
          ),
        ),
      ),
    );
  }
}
