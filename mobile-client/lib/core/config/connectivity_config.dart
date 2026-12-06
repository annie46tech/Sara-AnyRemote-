import '../protocol/signaling_messages.dart';

enum ConnectivityEnvironment {
  localDev,
  lanOnly,
  cloudStaging,
  production,
}

class ConnectivityProfile {
  final ConnectivityEnvironment environment;
  final String? cloudSignalingUrl;
  final List<String> fallbackStunUrls;

  const ConnectivityProfile({
    required this.environment,
    this.cloudSignalingUrl,
    this.fallbackStunUrls = const [],
  });

  factory ConnectivityProfile.lanOnly() => const ConnectivityProfile(
        environment: ConnectivityEnvironment.lanOnly,
      );

  factory ConnectivityProfile.localDev({
    String wsUrl = 'ws://127.0.0.1:8787/ws',
    List<String> stunUrls = const [],
  }) =>
      ConnectivityProfile(
        environment: ConnectivityEnvironment.localDev,
        cloudSignalingUrl: wsUrl,
        fallbackStunUrls: stunUrls,
      );

  factory ConnectivityProfile.cloudStaging({
    required String wssUrl,
    List<String> stunUrls = const [],
  }) {
    _assertSecureWss(wssUrl, ConnectivityEnvironment.cloudStaging);
    return ConnectivityProfile(
      environment: ConnectivityEnvironment.cloudStaging,
      cloudSignalingUrl: wssUrl,
      fallbackStunUrls: stunUrls,
    );
  }

  factory ConnectivityProfile.production({
    required String wssUrl,
    List<String> stunUrls = const [],
  }) {
    _assertSecureWss(wssUrl, ConnectivityEnvironment.production);
    return ConnectivityProfile(
      environment: ConnectivityEnvironment.production,
      cloudSignalingUrl: wssUrl,
      fallbackStunUrls: stunUrls,
    );
  }

  bool get usesCloudSignaling =>
      environment != ConnectivityEnvironment.lanOnly &&
      cloudSignalingUrl != null &&
      cloudSignalingUrl!.isNotEmpty;

  /// Merges server-minted IceServerDescriptors (e.g., ephemeral TURN credentials)
  /// with configured fallback STUN URLs for flutter_webrtc createPeerConnection().
  List<Map<String, dynamic>> buildWebRtcIceServers([List<IceServerDescriptor>? envelopeServers]) {
    final result = <Map<String, dynamic>>[];
    final seenUrls = <String>{};

    if (envelopeServers != null) {
      for (final s in envelopeServers) {
        if (s.urls.isEmpty) continue;
        result.add({
          'urls': s.urls.length == 1 ? s.urls.first : s.urls,
          if (s.username != null && s.username!.isNotEmpty) 'username': s.username,
          if (s.credential != null && s.credential!.isNotEmpty) 'credential': s.credential,
        });
        seenUrls.addAll(s.urls);
      }
    }

    for (final stun in fallbackStunUrls) {
      if (stun.isNotEmpty && !seenUrls.contains(stun)) {
        result.add({'urls': stun});
        seenUrls.add(stun);
      }
    }

    return result;
  }

  static void _assertSecureWss(String url, ConnectivityEnvironment env) {
    final uri = Uri.tryParse(url.trim());
    if (uri == null || uri.scheme.toLowerCase() != 'wss' || uri.host.isEmpty) {
      throw ArgumentError('Environment ${env.name} requires a valid wss:// signaling URL.');
    }
  }
}
