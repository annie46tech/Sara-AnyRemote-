import '../storage/trust_store.dart';

enum SessionPhase {
  idle,
  connectingSignaling,
  authenticatingSignaling,
  negotiatingWebRtc,
  dtlsConnecting,
  authenticatingSession,
  live,
  reconnecting,
  error,
  disconnected,
}

enum ConnectionQuality {
  excellent,
  good,
  fair,
  poor,
  offline,
}

class RemoteSessionState {
  final SessionPhase phase;
  final String statusText;
  final TrustedHost? host;
  final String? errorMessage;
  final int width;
  final int height;
  final int fps;
  final int decoderFps;
  final int bitrateKbps;
  final int rttMs;
  final double lossPercent;
  final String codecName;
  final bool isHardwareEncoder;
  final bool dtlsVerified;
  final String pathLabel;
  final bool hasVideoTrack;
  final String? lastReceivedClipboard;

  const RemoteSessionState({
    this.phase = SessionPhase.idle,
    this.statusText = 'Idle',
    this.host,
    this.errorMessage,
    this.width = 1920,
    this.height = 1080,
    this.fps = 0,
    this.decoderFps = 0,
    this.bitrateKbps = 0,
    this.rttMs = 0,
    this.lossPercent = 0,
    this.codecName = 'H.264',
    this.isHardwareEncoder = false,
    this.dtlsVerified = false,
    this.pathLabel = 'LAN Direct',
    this.hasVideoTrack = false,
    this.lastReceivedClipboard,
  });

  bool get isConnected => phase == SessionPhase.live;
  bool get isConnecting =>
      phase == SessionPhase.connectingSignaling ||
      phase == SessionPhase.authenticatingSignaling ||
      phase == SessionPhase.negotiatingWebRtc ||
      phase == SessionPhase.dtlsConnecting ||
      phase == SessionPhase.authenticatingSession ||
      phase == SessionPhase.reconnecting;

  int get effectiveFps => decoderFps > 0 ? decoderFps : fps;

  ConnectionQuality get quality {
    if (!isConnected) return ConnectionQuality.offline;
    if (rttMs <= 25 && lossPercent <= 0.5) return ConnectionQuality.excellent;
    if (rttMs <= 60 && lossPercent <= 2.0) return ConnectionQuality.good;
    if (rttMs <= 120 && lossPercent <= 5.0) return ConnectionQuality.fair;
    return ConnectionQuality.poor;
  }

  RemoteSessionState copyWith({
    SessionPhase? phase,
    String? statusText,
    TrustedHost? host,
    String? errorMessage,
    bool clearError = false,
    int? width,
    int? height,
    int? fps,
    int? decoderFps,
    int? bitrateKbps,
    int? rttMs,
    double? lossPercent,
    String? codecName,
    bool? isHardwareEncoder,
    bool? dtlsVerified,
    String? pathLabel,
    bool? hasVideoTrack,
    String? lastReceivedClipboard,
  }) {
    return RemoteSessionState(
      phase: phase ?? this.phase,
      statusText: statusText ?? this.statusText,
      host: host ?? this.host,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      width: width ?? this.width,
      height: height ?? this.height,
      fps: fps ?? this.fps,
      decoderFps: decoderFps ?? this.decoderFps,
      bitrateKbps: bitrateKbps ?? this.bitrateKbps,
      rttMs: rttMs ?? this.rttMs,
      lossPercent: lossPercent ?? this.lossPercent,
      codecName: codecName ?? this.codecName,
      isHardwareEncoder: isHardwareEncoder ?? this.isHardwareEncoder,
      dtlsVerified: dtlsVerified ?? this.dtlsVerified,
      pathLabel: pathLabel ?? this.pathLabel,
      hasVideoTrack: hasVideoTrack ?? this.hasVideoTrack,
      lastReceivedClipboard: lastReceivedClipboard ?? this.lastReceivedClipboard,
    );
  }
}
