class IceServerDescriptor {
  final List<String> urls;
  final String? username;
  final String? credential;

  const IceServerDescriptor({
    required this.urls,
    this.username,
    this.credential,
  });

  factory IceServerDescriptor.fromJson(Map<String, dynamic> json) {
    return IceServerDescriptor(
      urls: (json['urls'] as List<dynamic>? ?? const []).map((e) => e.toString()).toList(),
      username: json['username'] as String?,
      credential: json['credential'] as String?,
    );
  }

  Map<String, dynamic> toJson() => {
        'urls': urls,
        if (username != null) 'username': username,
        if (credential != null) 'credential': credential,
      };
}

class SignalingEnvelope {
  final String type;
  final String? fromDeviceId;
  final String? toDeviceId;
  final String? sessionId;
  final String? nonce;
  final String? signatureBase64Url;
  final String? sealedPayloadBase64Url;
  final String? plainPayloadJson;
  final List<IceServerDescriptor>? iceServers;
  final int timestampUnix;

  const SignalingEnvelope({
    required this.type,
    this.fromDeviceId,
    this.toDeviceId,
    this.sessionId,
    this.nonce,
    this.signatureBase64Url,
    this.sealedPayloadBase64Url,
    this.plainPayloadJson,
    this.iceServers,
    required this.timestampUnix,
  });

  factory SignalingEnvelope.fromJson(Map<String, dynamic> json) {
    final rawIce = json['iceServers'] as List<dynamic>?;
    return SignalingEnvelope(
      type: (json['type'] ?? '') as String,
      fromDeviceId: json['from'] as String?,
      toDeviceId: json['to'] as String?,
      sessionId: json['sessionId'] as String?,
      nonce: json['nonce'] as String?,
      signatureBase64Url: json['signature'] as String?,
      sealedPayloadBase64Url: json['sealedPayload'] as String?,
      plainPayloadJson: json['payload'] as String?,
      iceServers: rawIce?.map((e) => IceServerDescriptor.fromJson(e as Map<String, dynamic>)).toList(),
      timestampUnix: (json['timestamp'] as num?)?.toInt() ?? 0,
    );
  }

  Map<String, dynamic> toJson() => {
        'type': type,
        if (fromDeviceId != null) 'from': fromDeviceId,
        if (toDeviceId != null) 'to': toDeviceId,
        if (sessionId != null) 'sessionId': sessionId,
        if (nonce != null) 'nonce': nonce,
        if (signatureBase64Url != null) 'signature': signatureBase64Url,
        if (sealedPayloadBase64Url != null) 'sealedPayload': sealedPayloadBase64Url,
        if (plainPayloadJson != null) 'payload': plainPayloadJson,
        if (iceServers != null) 'iceServers': iceServers!.map((e) => e.toJson()).toList(),
        'timestamp': timestampUnix,
      };
}

class SealedSdpPayload {
  final String sdpType;
  final String sdp;
  final String dtlsFingerprint;
  final bool preferHevc;

  const SealedSdpPayload({
    required this.sdpType,
    required this.sdp,
    required this.dtlsFingerprint,
    this.preferHevc = false,
  });

  factory SealedSdpPayload.fromJson(Map<String, dynamic> json) {
    return SealedSdpPayload(
      sdpType: json['sdpType'] as String? ?? '',
      sdp: json['sdp'] as String? ?? '',
      dtlsFingerprint: json['dtlsFingerprint'] as String? ?? '',
      preferHevc: json['preferHevc'] as bool? ?? false,
    );
  }

  Map<String, dynamic> toJson() => {
        'sdpType': sdpType,
        'sdp': sdp,
        'dtlsFingerprint': dtlsFingerprint,
        'preferHevc': preferHevc,
      };
}

class SealedIceCandidatePayload {
  final String candidate;
  final String? sdpMid;
  final int sdpMLineIndex;

  const SealedIceCandidatePayload({
    required this.candidate,
    this.sdpMid,
    required this.sdpMLineIndex,
  });

  factory SealedIceCandidatePayload.fromJson(Map<String, dynamic> json) {
    return SealedIceCandidatePayload(
      candidate: json['candidate'] as String? ?? '',
      sdpMid: json['sdpMid'] as String?,
      sdpMLineIndex: (json['sdpMLineIndex'] as num?)?.toInt() ?? 0,
    );
  }

  Map<String, dynamic> toJson() => {
        'candidate': candidate,
        if (sdpMid != null) 'sdpMid': sdpMid,
        'sdpMLineIndex': sdpMLineIndex,
      };
}
