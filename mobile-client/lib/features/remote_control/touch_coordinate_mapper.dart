import 'dart:math' as math;
import 'dart:ui';

/// Maps mobile screen pointer positions through pinch-zoom/pan viewport state
/// and BoxFit.contain video letterboxing into Win32 SendInput 0..65535 coordinates.
class TouchCoordinateMapper {
  TouchCoordinateMapper._();

  static Rect computeContainedVideoRect({
    required Size viewportSize,
    required int videoWidth,
    required int videoHeight,
  }) {
    if (viewportSize.width <= 0 || viewportSize.height <= 0 || videoWidth <= 0 || videoHeight <= 0) {
      return Offset.zero & viewportSize;
    }

    final viewAspect = viewportSize.width / viewportSize.height;
    final videoAspect = videoWidth / videoHeight;

    double drawWidth;
    double drawHeight;
    if (viewAspect > videoAspect) {
      drawHeight = viewportSize.height;
      drawWidth = drawHeight * videoAspect;
    } else {
      drawWidth = viewportSize.width;
      drawHeight = drawWidth / videoAspect;
    }

    final left = (viewportSize.width - drawWidth) / 2.0;
    final top = (viewportSize.height - drawHeight) / 2.0;
    return Rect.fromLTWH(left, top, drawWidth, drawHeight);
  }

  /// Transforms a viewport-space touch [localPosition] (transformed by [scale] + [panOffset]
  /// anchored at top-left before transform, i.e., `screen = content * scale + panOffset`)
  /// into normalized (0..65535) Windows desktop coordinates.
  static ({int x, int y}) mapViewportPointToNormalized({
    required Offset localPosition,
    required Size viewportSize,
    required int videoWidth,
    required int videoHeight,
    double scale = 1.0,
    Offset panOffset = Offset.zero,
  }) {
    final safeScale = scale <= 0 ? 1.0 : scale;
    final unzoomedPoint = (localPosition - panOffset) / safeScale;
    final videoRect = computeContainedVideoRect(
      viewportSize: viewportSize,
      videoWidth: videoWidth,
      videoHeight: videoHeight,
    );

    if (videoRect.width <= 0 || videoRect.height <= 0) {
      return (x: 32768, y: 32768);
    }

    final normX = ((unzoomedPoint.dx - videoRect.left) / videoRect.width).clamp(0.0, 1.0);
    final normY = ((unzoomedPoint.dy - videoRect.top) / videoRect.height).clamp(0.0, 1.0);

    return (
      x: (normX * 65535.0).round().clamp(0, 65535),
      y: (normY * 65535.0).round().clamp(0, 65535),
    );
  }

  static Offset clampPanOffset({
    required Offset rawPan,
    required Size viewportSize,
    required double scale,
  }) {
    if (scale <= 1.0) return Offset.zero;
    final minX = math.min(0.0, viewportSize.width * (1.0 - scale));
    final minY = math.min(0.0, viewportSize.height * (1.0 - scale));
    return Offset(
      rawPan.dx.clamp(minX, 0.0),
      rawPan.dy.clamp(minY, 0.0),
    );
  }
}
