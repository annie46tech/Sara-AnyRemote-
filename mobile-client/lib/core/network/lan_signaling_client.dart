import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import '../crypto/base_codecs.dart';
import '../crypto/device_identity.dart';
import '../protocol/signaling_messages.dart';

class LanHostChallenge {
  final String hostId;
  final String hostName;
  final Uint8List hostEd25519Pub;
  final Uint8List hostX25519Pub;
  final String nonce;

  const LanHostChallenge({
    required this.hostId,
    required this.hostName,
    required this.hostEd25519Pub,
    required this.hostX25519Pub,
    required this.nonce,
  });
}

class PairingResult {
  final bool approved;
  final String hostId;
  final String hostName;
  final String? sas;
  final String? rejectReason;
  final Uint8List hostEd25519Pub;
  final Uint8List hostX25519Pub;

  const PairingResult({
    required this.approved,
    required this.hostId,
    required this.hostName,
    this.sas,
    this.rejectReason,
    required this.hostEd25519Pub,
    required this.hostX25519Pub,
  });
}

/// Authenticated WebSocket signaling client connecting directly to the Windows Host's
/// LAN signaling broker (`ws://<lan-ip>:47832/ws`).
class LanSignalingClient {
  final DeviceIdentity identity;

  WebSocket? _ws;
  StreamSubscription<dynamic>? _sub;
  final StreamController<SignalingEnvelope> _incoming = StreamController<SignalingEnvelope>.broadcast();
  Completer<LanHostChallenge>? _challengeCompleter;
  Completer<bool>? _authOkCompleter;
  Completer<PairingResult>? _pairResultCompleter;
  LanHostChallenge? _challenge;

  Stream<SignalingEnvelope> get envelopes => _incoming.stream;
  LanHostChallenge? get challenge => _challenge;
  bool get isOpen => _ws != null && _ws!.readyState == WebSocket.open;

  LanSignalingClient(this.identity);

  Future<LanHostChallenge> connect(String wsUrl, {Duration timeout = const Duration(seconds: 6)}) async {
    await close();

    _challengeCompleter = Completer<LanHostChallenge>();
    _ws = await WebSocket.connect(wsUrl).timeout(timeout);
    _ws!.pingInterval = const Duration(seconds: 15);

    _sub = _ws!.listen(
      _onMessage,
      onError: (Object err) {
        _failPending(err);
      },
      onDone: () {
        _failPending(const SocketException('Signaling WebSocket closed.'));
      },
    );

    return _challengeCompleter!.future.timeout(timeout);
  }

  /// Connects and authenticates with a Sara (AnyRemote) cloud signaling server
  /// (`register` -> `auth_challenge` -> `auth_response` -> `auth_ok`) while pinning target host keys.
  Future<LanHostChallenge> connectCloudAndAuthenticate({
    required String wsUrl,
    required String targetHostId,
    required String targetHostName,
    required Uint8List targetHostEd25519Pub,
    required Uint8List targetHostX25519Pub,
    String clientName = 'Android Device',
    Duration timeout = const Duration(seconds: 10),
  }) async {
    await close();

    _challengeCompleter = Completer<LanHostChallenge>();
    _authOkCompleter = Completer<bool>();
    _ws = await WebSocket.connect(wsUrl).timeout(timeout);
    _ws!.pingInterval = const Duration(seconds: 15);

    _sub = _ws!.listen(
      _onMessage,
      onError: (Object err) => _failPending(err),
      onDone: () => _failPending(const SocketException('Cloud signaling WebSocket closed.')),
    );

    final regTs = DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000;
    await sendEnvelope(SignalingEnvelope(
      type: 'register',
      fromDeviceId: identity.deviceId,
      plainPayloadJson: jsonEncode({
        'deviceId': identity.deviceId,
        'deviceName': clientName,
        'platform': 'android',
        'ed25519Pub': identity.ed25519PubB64Url,
        'x25519Pub': identity.x25519PubB64Url,
      }),
      timestampUnix: regTs,
    ));

    final rawChallenge = await _challengeCompleter!.future.timeout(timeout);
    final pinnedChallenge = LanHostChallenge(
      hostId: targetHostId,
      hostName: targetHostName,
      hostEd25519Pub: targetHostEd25519Pub,
      hostX25519Pub: targetHostX25519Pub,
      nonce: rawChallenge.nonce,
    );
    _challenge = pinnedChallenge;

    final now = DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000;
    final sig = await identity.signBase64Url('auth|${identity.deviceId}|${rawChallenge.nonce}|$now');
    await sendEnvelope(SignalingEnvelope(
      type: 'auth_response',
      fromDeviceId: identity.deviceId,
      nonce: rawChallenge.nonce,
      signatureBase64Url: sig,
      timestampUnix: now,
    ));

    final ok = await _authOkCompleter!.future.timeout(timeout);
    if (!ok) {
      throw StateError('Cloud signaling rejected device authentication.');
    }

    return pinnedChallenge;
  }

  Future<PairingResult> sendPairRequest({
    required String clientName,
    required String platform,
    required String pairingSecretOrManualCode,
    Duration timeout = const Duration(seconds: 120),
  }) async {
    final ch = _challenge;
    if (ch == null || !isOpen) {
      throw StateError('Not connected to host LAN signaling.');
    }

    _pairResultCompleter = Completer<PairingResult>();
    final now = DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000;
    // Match PairingManager.cs: $"pair-req|{hostId}|{clientId}|{x25519Pub}|{secret}|{timestamp}"
    final payloadToSign =
        'pair-req|${ch.hostId}|${identity.deviceId}|${identity.x25519PubB64Url}|$pairingSecretOrManualCode|$now';
    final sig = await identity.signBase64Url(payloadToSign);

    final innerJson = jsonEncode({
      'clientName': clientName,
      'platform': platform,
      'ed25519Pub': identity.ed25519PubB64Url,
      'x25519Pub': identity.x25519PubB64Url,
      'pairingSecret': pairingSecretOrManualCode,
      'signature': sig,
      'timestamp': now,
    });

    await sendEnvelope(SignalingEnvelope(
      type: 'pair_request',
      fromDeviceId: identity.deviceId,
      toDeviceId: ch.hostId,
      plainPayloadJson: innerJson,
      timestampUnix: now,
    ));

    return _pairResultCompleter!.future.timeout(timeout);
  }

  Future<void> authenticate({Duration timeout = const Duration(seconds: 8)}) async {
    final ch = _challenge;
    if (ch == null || !isOpen) {
      throw StateError('Not connected to host LAN signaling.');
    }

    _authOkCompleter = Completer<bool>();
    final now = DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000;
    final msg = 'auth|${identity.deviceId}|${ch.nonce}|$now';
    final sig = await identity.signBase64Url(msg);

    await sendEnvelope(SignalingEnvelope(
      type: 'auth_response',
      fromDeviceId: identity.deviceId,
      toDeviceId: ch.hostId,
      nonce: ch.nonce,
      signatureBase64Url: sig,
      timestampUnix: now,
    ));

    final ok = await _authOkCompleter!.future.timeout(timeout);
    if (!ok) {
      throw StateError('Host rejected client authentication.');
    }
  }

  Future<void> sendEnvelope(SignalingEnvelope envelope) async {
    final ws = _ws;
    if (ws == null || ws.readyState != WebSocket.open) {
      throw StateError('Signaling WebSocket is not connected.');
    }
    ws.add(jsonEncode(envelope.toJson()));
  }

  void _onMessage(dynamic data) {
    if (data is! String) return;
    try {
      final map = jsonDecode(data) as Map<String, dynamic>;
      final env = SignalingEnvelope.fromJson(map);

      switch (env.type) {
        case 'auth_challenge':
          final payloadMap = env.plainPayloadJson != null
              ? jsonDecode(env.plainPayloadJson!) as Map<String, dynamic>
              : const <String, dynamic>{};
          final ch = LanHostChallenge(
            hostId: payloadMap['hostId'] as String? ?? env.fromDeviceId ?? '',
            hostName: payloadMap['hostName'] as String? ?? 'Windows PC',
            hostEd25519Pub: fromBase64Url(payloadMap['ed25519Pub'] as String? ?? ''),
            hostX25519Pub: fromBase64Url(payloadMap['x25519Pub'] as String? ?? ''),
            nonce: env.nonce ?? '',
          );
          _challenge = ch;
          if (_challengeCompleter != null && !_challengeCompleter!.isCompleted) {
            _challengeCompleter!.complete(ch);
          }
          break;

        case 'pair_approved':
          final pMap = env.plainPayloadJson != null
              ? jsonDecode(env.plainPayloadJson!) as Map<String, dynamic>
              : const <String, dynamic>{};
          final ch = _challenge;
          if (_pairResultCompleter != null && !_pairResultCompleter!.isCompleted && ch != null) {
            final approvedEd = pMap['ed25519Pub'] as String?;
            final approvedX = pMap['x25519Pub'] as String?;
            _pairResultCompleter!.complete(PairingResult(
              approved: true,
              hostId: pMap['hostId'] as String? ?? ch.hostId,
              hostName: pMap['hostName'] as String? ?? ch.hostName,
              sas: pMap['sas'] as String?,
              hostEd25519Pub: (approvedEd != null && approvedEd.isNotEmpty)
                  ? fromBase64Url(approvedEd)
                  : ch.hostEd25519Pub,
              hostX25519Pub: (approvedX != null && approvedX.isNotEmpty)
                  ? fromBase64Url(approvedX)
                  : ch.hostX25519Pub,
            ));
          }
          break;

        case 'pair_rejected':
          final pMap = env.plainPayloadJson != null
              ? jsonDecode(env.plainPayloadJson!) as Map<String, dynamic>
              : const <String, dynamic>{};
          final ch = _challenge;
          if (_pairResultCompleter != null && !_pairResultCompleter!.isCompleted && ch != null) {
            _pairResultCompleter!.complete(PairingResult(
              approved: false,
              hostId: ch.hostId,
              hostName: ch.hostName,
              rejectReason: pMap['reason'] as String? ?? 'Pairing rejected',
              hostEd25519Pub: ch.hostEd25519Pub,
              hostX25519Pub: ch.hostX25519Pub,
            ));
          }
          break;

        case 'auth_ok':
          if (_authOkCompleter != null && !_authOkCompleter!.isCompleted) {
            _authOkCompleter!.complete(true);
          }
          break;

        case 'auth_error':
          final pMap = env.plainPayloadJson != null
              ? jsonDecode(env.plainPayloadJson!) as Map<String, dynamic>
              : const <String, dynamic>{};
          final reason = pMap['reason'] as String? ?? 'Authentication error';
          if (_authOkCompleter != null && !_authOkCompleter!.isCompleted) {
            _authOkCompleter!.completeError(StateError(reason));
          }
          _incoming.add(env);
          break;

        default:
          _incoming.add(env);
          break;
      }
    } catch (_) {}
  }

  void _failPending(Object error) {
    if (_challengeCompleter != null && !_challengeCompleter!.isCompleted) {
      _challengeCompleter!.completeError(error);
    }
    if (_authOkCompleter != null && !_authOkCompleter!.isCompleted) {
      _authOkCompleter!.completeError(error);
    }
    if (_pairResultCompleter != null && !_pairResultCompleter!.isCompleted) {
      _pairResultCompleter!.completeError(error);
    }
  }

  Future<void> close() async {
    await _sub?.cancel();
    _sub = null;
    try {
      await _ws?.close();
    } catch (_) {}
    _ws = null;
    _challenge = null;
  }

  Future<void> dispose() async {
    await close();
    await _incoming.close();
  }
}
