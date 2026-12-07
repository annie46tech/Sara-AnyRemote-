import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:wakelock_plus/wakelock_plus.dart';
import '../config/connectivity_config.dart';
import '../crypto/base_codecs.dart';
import '../crypto/device_identity.dart';
import '../network/lan_signaling_client.dart';
import '../protocol/signaling_messages.dart';
import '../protocol/wire_codec.dart';
import '../protocol/wire_messages.dart';
import '../storage/trust_store.dart';
import 'remote_session_state.dart';

class RemoteSessionController extends Notifier<RemoteSessionState> {
  final RTCVideoRenderer renderer = RTCVideoRenderer();

  LanSignalingClient? _signaling;
  StreamSubscription<SignalingEnvelope>? _sigSub;
  RTCPeerConnection? _pc;
  RTCDataChannel? _controlDc;
  RTCDataChannel? _mouseMoveDc;
  Timer? _statsTimer;
  Timer? _answerHintTimer;
  Timer? _answerTimeoutTimer;
  bool _hasTurnServer = false;

  DeviceIdentity? _identity;
  TrustedHost? _host;
  String _sessionId = '';
  bool _remoteDescSet = false;
  bool _userDisconnected = false;
  bool _rendererInitialized = false;
  bool _iceRestartInFlight = false;
  final List<RTCIceCandidate> _pendingRemoteCandidates = [];
  final Set<(int vk, int scan, bool ext)> _heldKeys = {};
  int _mouseSeq = 0;
  int _lastDecodedFrames = 0;
  int _lastBytesReceived = 0;
  int _lastPacketsReceived = 0;
  int _lastPacketsLost = 0;
  DateTime _lastStatsTime = DateTime.now();

  @override
  RemoteSessionState build() {
    ref.onDispose(() {
      unawaited(_cleanupEverything());
    });
    return const RemoteSessionState();
  }

  Future<void> connect({
    required DeviceIdentity identity,
    required TrustedHost host,
    String? overrideWsUrl,
    ConnectivityProfile? connectivity,
    List<IceServerDescriptor>? initialIceServers,
  }) async {
    await disconnect(intentional: false);
    _userDisconnected = false;
    _identity = identity;
    _host = host;
    _sessionId = _generateSessionId();
    _remoteDescSet = false;
    _pendingRemoteCandidates.clear();
    _heldKeys.clear();
    _mouseSeq = 0;

    final profile = connectivity ?? ConnectivityProfile.lanOnly();
    final lanCandidate = (overrideWsUrl != null && overrideWsUrl.isNotEmpty)
        ? overrideWsUrl
        : (!host.lastWsUrl.startsWith('wss://') ? host.lastWsUrl : '');
    final cloudCandidate = profile.usesCloudSignaling
        ? profile.cloudSignalingUrl!
        : (host.lastWsUrl.startsWith('wss://') ? host.lastWsUrl : '');

    if (lanCandidate.isEmpty && cloudCandidate.isEmpty) {
      state = RemoteSessionState(
        phase: SessionPhase.error,
        host: host,
        statusText: 'No signaling WebSocket endpoint known for this PC',
        errorMessage: 'Discover this PC on Wi-Fi or configure your Cloud Signaling server.',
      );
      return;
    }

    try {
      if (!_rendererInitialized) {
        await renderer.initialize();
        _rendererInitialized = true;
      }

      try {
        await WakelockPlus.enable();
      } catch (_) {}

      final sig = LanSignalingClient(identity);
      _signaling = sig;

      bool connectedViaCloud = false;
      if (lanCandidate.isNotEmpty) {
        state = RemoteSessionState(
          phase: SessionPhase.connectingSignaling,
          host: host,
          statusText: 'Connecting to ${host.hostName} on Wi-Fi...',
        );

        try {
          // Use a snappy probe timeout when Cloud fallback is available so kilometers-away connections fail over fast.
          final lanTimeout = cloudCandidate.isNotEmpty
              ? const Duration(seconds: 3)
              : const Duration(seconds: 6);
          final challenge = await sig.connect(lanCandidate, timeout: lanTimeout);

          if (challenge.hostId.toUpperCase() != host.hostId.toUpperCase()) {
            throw StateError('Connected PC ID (${challenge.hostId}) does not match expected host (${host.hostId}).');
          }

          state = state.copyWith(
            phase: SessionPhase.authenticatingSignaling,
            statusText: 'Authenticating Ed25519 identity...',
          );
          await sig.authenticate();
        } catch (lanErr) {
          if (cloudCandidate.isEmpty) rethrow;
          debugPrint('[AnyRemote] LAN unreachable ($lanErr); falling back to Cloud WAN ($cloudCandidate)');
          connectedViaCloud = true;
        }
      } else {
        connectedViaCloud = true;
      }

      if (connectedViaCloud) {
        state = RemoteSessionState(
          phase: SessionPhase.connectingSignaling,
          host: host,
          statusText: 'Connecting to Sara Cloud WAN for ${host.hostName}...',
        );
        await sig.connectCloudAndAuthenticate(
          wsUrl: cloudCandidate,
          targetHostId: host.hostId,
          targetHostName: host.hostName,
          targetHostEd25519Pub: host.ed25519PublicKey,
          targetHostX25519Pub: host.x25519PublicKey,
        );
      }

      _sigSub = sig.envelopes.listen(_onSignalingEnvelope);

      state = state.copyWith(
        phase: SessionPhase.negotiatingWebRtc,
        statusText: 'Creating WebRTC offer & channels...',
      );

      final configuredIceServers = profile.buildWebRtcIceServers(initialIceServers);
      _hasTurnServer = hasTurnServerConfig(configuredIceServers);
      final pc = await createPeerConnection({
        'iceServers': configuredIceServers,
        'sdpSemantics': 'unified-plan',
      });
      _pc = pc;

      // Mandatory per interop spec: create ordered 'control' and unreliable 'mouse-move' BEFORE createOffer()
      final ctrlDc = await pc.createDataChannel('control', RTCDataChannelInit()..ordered = true);
      final moveDc = await pc.createDataChannel(
        'mouse-move',
        RTCDataChannelInit()
          ..ordered = false
          ..maxRetransmits = 0,
      );
      _controlDc = ctrlDc;
      _mouseMoveDc = moveDc;
      _attachControlChannel(ctrlDc);

      final videoTransceiver = await pc.addTransceiver(
        kind: RTCRtpMediaType.RTCRtpMediaTypeVideo,
        init: RTCRtpTransceiverInit(direction: TransceiverDirection.RecvOnly),
      );
      await _preferH264Codec(videoTransceiver);

      pc.onTrack = (RTCTrackEvent event) async {
        if (event.track.kind != 'video') return;
        if (event.streams.isNotEmpty) {
          renderer.srcObject = event.streams.first;
        } else {
          final synthetic = await createLocalMediaStream('anyremote-desktop');
          await synthetic.addTrack(event.track);
          renderer.srcObject = synthetic;
        }
        state = state.copyWith(hasVideoTrack: true);
      };

      pc.onIceCandidate = (RTCIceCandidate cand) {
        if ((cand.candidate ?? '').isEmpty) return;
        unawaited(_sendSealedIceCandidate(cand));
      };

      pc.onConnectionState = (RTCPeerConnectionState connState) {
        if (_userDisconnected) return;
        switch (connState) {
          case RTCPeerConnectionState.RTCPeerConnectionStateConnected:
            state = state.copyWith(dtlsVerified: true);
            break;
          case RTCPeerConnectionState.RTCPeerConnectionStateDisconnected:
            state = state.copyWith(
              phase: SessionPhase.reconnecting,
              statusText: 'Network interrupted — attempting ICE recovery...',
            );
            releaseAllHeldKeys();
            unawaited(requestIceRestart());
            break;
          case RTCPeerConnectionState.RTCPeerConnectionStateFailed:
            releaseAllHeldKeys();
            if (!_iceRestartInFlight) {
              unawaited(requestIceRestart());
            } else {
              state = state.copyWith(
                phase: SessionPhase.error,
                statusText: 'Connection failed',
                errorMessage: classifyConnectionError(
                  'WebRTC ICE connection failed.',
                  hasTurnServer: _hasTurnServer,
                ),
              );
            }
            break;
          case RTCPeerConnectionState.RTCPeerConnectionStateClosed:
            releaseAllHeldKeys();
            if (!_userDisconnected && state.phase != SessionPhase.error) {
              state = state.copyWith(
                phase: SessionPhase.disconnected,
                statusText: 'Session closed by host',
              );
            }
            break;
          default:
            break;
        }
      };

      final offer = await pc.createOffer({
        'mandatory': {
          'OfferToReceiveAudio': false,
          'OfferToReceiveVideo': true,
        },
        'optional': <dynamic>[],
      });
      await pc.setLocalDescription(offer);
      debugPrint('[AnyRemote] Local SDP offer created (${offer.sdp?.length ?? 0} chars)');

      final dtlsFp = extractDtlsFingerprint(offer.sdp ?? '') ?? '';
      await _sendSignedSdpEnvelope(
        type: 'session_offer',
        signPrefix: 'offer',
        sdpPayload: SealedSdpPayload(
          sdpType: 'offer',
          sdp: offer.sdp ?? '',
          dtlsFingerprint: dtlsFp,
          preferHevc: false,
        ),
      );

      state = state.copyWith(
        phase: SessionPhase.dtlsConnecting,
        statusText: 'Waiting for Windows host answer...',
      );
      _cancelNegotiationTimers();
      _answerHintTimer = Timer(const Duration(milliseconds: 3500), () {
        if (!_userDisconnected && !_remoteDescSet && state.phase == SessionPhase.dtlsConnecting) {
          state = state.copyWith(
            statusText: 'Host awaiting approval — confirm on Windows Host if prompted...',
          );
        }
      });
      _answerTimeoutTimer = Timer(const Duration(seconds: 20), () {
        if (!_userDisconnected && !_remoteDescSet) {
          releaseAllHeldKeys();
          state = state.copyWith(
            phase: SessionPhase.error,
            statusText: 'Host unresponsive',
            errorMessage: 'Timed out waiting for Windows Host response. Confirm Sara Host is online and paired.',
          );
          unawaited(_cleanupConnectionOnly());
        }
      });

      _startStatsPolling();
    } catch (e) {
      await _cleanupConnectionOnly();
      state = state.copyWith(
        phase: SessionPhase.error,
        statusText: 'Connection failed',
        errorMessage: classifyConnectionError(e.toString(), hasTurnServer: _hasTurnServer),
      );
    }
  }

  Future<void> requestIceRestart() async {
    final pc = _pc;
    final sig = _signaling;
    if (pc == null || sig == null || !sig.isOpen || _iceRestartInFlight || _userDisconnected) {
      return;
    }

    _iceRestartInFlight = true;
    releaseAllHeldKeys();
    try {
      await pc.restartIce();
      final offer = await pc.createOffer({'iceRestart': true});
      await pc.setLocalDescription(offer);
      final dtlsFp = extractDtlsFingerprint(offer.sdp ?? '') ?? '';
      await _sendSignedSdpEnvelope(
        type: 'ice_restart',
        signPrefix: 'ice_restart',
        sdpPayload: SealedSdpPayload(
          sdpType: 'offer',
          sdp: offer.sdp ?? '',
          dtlsFingerprint: dtlsFp,
        ),
      );
    } catch (_) {
      // Next state callback / user retry handles persistent disconnect
    } finally {
      _iceRestartInFlight = false;
    }
  }

  Future<void> _sendSignedSdpEnvelope({
    required String type,
    required String signPrefix,
    required SealedSdpPayload sdpPayload,
  }) async {
    final identity = _identity!;
    final host = _host!;
    final sig = _signaling!;

    final sealedBytes = await identity.sealEnvelope(
      peerX25519PublicKey: host.x25519PublicKey,
      plaintext: Uint8List.fromList(utf8.encode(jsonEncode(sdpPayload.toJson()))),
      aad: Uint8List.fromList(utf8.encode(_sessionId)),
    );
    final sealedB64 = toBase64Url(sealedBytes);
    final ts = DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000;
    final outerSig = await identity.signBase64Url('$signPrefix|$_sessionId|${identity.deviceId}|$sealedB64|$ts');

    await sig.sendEnvelope(SignalingEnvelope(
      type: type,
      fromDeviceId: identity.deviceId,
      toDeviceId: host.hostId,
      sessionId: _sessionId,
      sealedPayloadBase64Url: sealedB64,
      signatureBase64Url: outerSig,
      timestampUnix: ts,
    ));
  }

  Future<void> _sendSealedIceCandidate(RTCIceCandidate cand) async {
    final identity = _identity;
    final host = _host;
    final sig = _signaling;
    if (identity == null || host == null || sig == null || !sig.isOpen) return;

    final candPayload = SealedIceCandidatePayload(
      candidate: cand.candidate ?? '',
      sdpMid: cand.sdpMid,
      sdpMLineIndex: cand.sdpMLineIndex ?? 0,
    );
    final sealedBytes = await identity.sealEnvelope(
      peerX25519PublicKey: host.x25519PublicKey,
      plaintext: Uint8List.fromList(utf8.encode(jsonEncode(candPayload.toJson()))),
      aad: Uint8List.fromList(utf8.encode(_sessionId)),
    );
    final sealedB64 = toBase64Url(sealedBytes);
    final ts = DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000;
    final outerSig = await identity.signBase64Url('ice|$_sessionId|${identity.deviceId}|$sealedB64|$ts');

    await sig.sendEnvelope(SignalingEnvelope(
      type: 'ice_candidate',
      fromDeviceId: identity.deviceId,
      toDeviceId: host.hostId,
      sessionId: _sessionId,
      sealedPayloadBase64Url: sealedB64,
      signatureBase64Url: outerSig,
      timestampUnix: ts,
    ));
  }

  Future<void> _onSignalingEnvelope(SignalingEnvelope env) async {
    final identity = _identity;
    final host = _host;
    final pc = _pc;
    if (identity == null || host == null || pc == null) return;

    try {
      switch (env.type) {
        case 'session_terminate':
          _cancelNegotiationTimers();
          releaseAllHeldKeys();
          state = state.copyWith(
            phase: SessionPhase.disconnected,
            statusText: 'Session terminated cleanly',
          );
          await _cleanupConnectionOnly();
          break;

        case 'session_rejected':
          _cancelNegotiationTimers();
          final p = env.plainPayloadJson != null
              ? jsonDecode(env.plainPayloadJson!) as Map<String, dynamic>
              : const <String, dynamic>{};
          state = state.copyWith(
            phase: SessionPhase.error,
            statusText: 'Session rejected',
            errorMessage: p['reason'] as String? ?? 'Rejected on host PC.',
          );
          await _cleanupConnectionOnly();
          break;

        case 'session_answer':
          _cancelNegotiationTimers();
          if (env.sealedPayloadBase64Url == null || env.signatureBase64Url == null) return;
          final msg = 'answer|${env.sessionId}|${env.fromDeviceId}|${env.sealedPayloadBase64Url}|${env.timestampUnix}';
          final verified = await DeviceIdentity.verify(
            ed25519PublicKey: host.ed25519PublicKey,
            message: utf8.encode(msg),
            signature: fromBase64Url(env.signatureBase64Url!),
          );
          if (!verified) {
            throw StateError('Host Ed25519 signature verification failed on session_answer.');
          }

          final plainBytes = await identity.openEnvelope(
            sealedEnvelope: fromBase64Url(env.sealedPayloadBase64Url!),
            aad: Uint8List.fromList(utf8.encode(_sessionId)),
          );
          final ans = SealedSdpPayload.fromJson(jsonDecode(utf8.decode(plainBytes)) as Map<String, dynamic>);

          // Verify DTLS fingerprint embedded in Answer SDP matches sealed dtlsFingerprint
          final sdpFp = normalizeDtlsFingerprint(extractDtlsFingerprint(ans.sdp) ?? '');
          final sealedFp = normalizeDtlsFingerprint(ans.dtlsFingerprint);
          if (sealedFp.isNotEmpty && sdpFp.isNotEmpty && sdpFp != sealedFp) {
            throw StateError('Answer SDP DTLS fingerprint does not match HPKE-sealed fingerprint.');
          }

          await pc.setRemoteDescription(RTCSessionDescription(ans.sdp, 'answer'));
          debugPrint('[AnyRemote] Remote SDP answer applied; DTLS fpVerified=${sealedFp.isNotEmpty && sdpFp == sealedFp}');
          _remoteDescSet = true;
          for (final pending in _pendingRemoteCandidates) {
            await pc.addCandidate(pending);
          }
          _pendingRemoteCandidates.clear();

          state = state.copyWith(
            phase: SessionPhase.authenticatingSession,
            dtlsVerified: sealedFp.isNotEmpty && sdpFp == sealedFp,
            statusText: 'Establishing DTLS-SRTP & authenticating DataChannel...',
          );
          break;

        case 'ice_candidate':
          if (env.sealedPayloadBase64Url == null || env.signatureBase64Url == null) return;
          final msg = 'ice|${env.sessionId}|${env.fromDeviceId}|${env.sealedPayloadBase64Url}|${env.timestampUnix}';
          final verified = await DeviceIdentity.verify(
            ed25519PublicKey: host.ed25519PublicKey,
            message: utf8.encode(msg),
            signature: fromBase64Url(env.signatureBase64Url!),
          );
          if (!verified) return;

          final plainBytes = await identity.openEnvelope(
            sealedEnvelope: fromBase64Url(env.sealedPayloadBase64Url!),
            aad: Uint8List.fromList(utf8.encode(_sessionId)),
          );
          final cand = SealedIceCandidatePayload.fromJson(jsonDecode(utf8.decode(plainBytes)) as Map<String, dynamic>);
          if (cand.candidate.isEmpty) return;

          final normalizedCand = cand.candidate.startsWith('a=') ? cand.candidate.substring(2) : cand.candidate;
          final safeMid = (cand.sdpMid != null && cand.sdpMid!.isNotEmpty)
              ? cand.sdpMid!
              : cand.sdpMLineIndex.toString();
          debugPrint('[AnyRemote] Remote ICE mid=$safeMid idx=${cand.sdpMLineIndex}: $normalizedCand');
          final rtcCand = RTCIceCandidate(normalizedCand, safeMid, cand.sdpMLineIndex);
          if (_remoteDescSet) {
            await pc.addCandidate(rtcCand);
          } else {
            _pendingRemoteCandidates.add(rtcCand);
          }
          break;
      }
    } catch (e) {
      state = state.copyWith(
        phase: SessionPhase.error,
        statusText: 'Security / negotiation error',
        errorMessage: e.toString(),
      );
      await _cleanupConnectionOnly();
    }
  }

  void _attachControlChannel(RTCDataChannel dc) {
    dc.onMessage = (RTCDataChannelMessage message) async {
      if (!message.isBinary) return;
      try {
        final decoded = WireCodec.decode(message.binary);
        switch (decoded) {
          case ControlJsonMessage ctrl:
            final jsonMap = jsonDecode(ctrl.json) as Map<String, dynamic>;
            final type = jsonMap['type'] as String? ?? '';
            if (type == 'session_challenge') {
              final nonce = jsonMap['nonce'] as String? ?? '';
              final sessId = jsonMap['sessionId'] as String? ?? _sessionId;
              final identity = _identity!;
              final sig = await identity.signBase64Url('session|$sessId|${identity.deviceId}|$nonce');
              final reply = jsonEncode({'type': 'session_auth', 'signature': sig});
              _sendOnControl(ControlJsonMessage(reply));
            } else if (type == 'session_ready') {
              debugPrint('[AnyRemote] DataChannel session_ready authenticated');
              state = state.copyWith(
                phase: SessionPhase.live,
                statusText: 'Connected (DTLS-SRTP + Ed25519 Verified)',
              );
            } else if (type == 'capture_error') {
              state = state.copyWith(
                errorMessage: 'Windows capture error: ${jsonMap['message'] ?? 'Unknown'}',
              );
            } else if (type == 'clipboard_sync') {
              final txt = jsonMap['text'] as String?;
              if (txt != null) {
                state = state.copyWith(lastReceivedClipboard: txt);
              }
            }
            break;

          case TelemetryMessage tele:
            state = state.copyWith(
              width: tele.width > 0 ? tele.width : state.width,
              height: tele.height > 0 ? tele.height : state.height,
              fps: tele.fps,
              bitrateKbps: tele.bitrateKbps,
              rttMs: tele.rttMs > 0 ? tele.rttMs : state.rttMs,
              lossPercent: tele.lossPercent,
              isHardwareEncoder: tele.isHardwareEncoder,
              codecName: tele.isHevc ? 'HEVC' : 'H.264',
            );
            break;

          default:
            break;
        }
      } catch (_) {}
    };
  }

  void _startStatsPolling() {
    _statsTimer?.cancel();
    _lastDecodedFrames = 0;
    _lastBytesReceived = 0;
    _lastPacketsReceived = 0;
    _lastPacketsLost = 0;
    _lastStatsTime = DateTime.now();

    _statsTimer = Timer.periodic(const Duration(milliseconds: 1500), (_) async {
      final pc = _pc;
      if (pc == null) return;
      try {
        final reports = await pc.getStats();
        final now = DateTime.now();
        final dt = now.difference(_lastStatsTime).inMilliseconds / 1000.0;

        int? decFps;
        int? width;
        int? height;
        int? rttMs;
        int? rxBitrateKbps;
        double? lossPct;
          String? decImpl;
          String? chosenLocalId;
          String? chosenRemoteId;
          final candidatesById = <String, String>{};
          for (final r in reports) {
            final v = r.values;
            if ((r.type == 'local-candidate' || r.type == 'remote-candidate') &&
                v['candidateType'] is String) {
              candidatesById[r.id] = v['candidateType'] as String;
            }
          }
          for (final r in reports) {
            final v = r.values;
            if (r.type == 'inbound-rtp' && (v['kind'] == 'video' || v['mediaType'] == 'video')) {
              final fpsStat = v['framesPerSecond'];
              if (fpsStat is num && fpsStat > 0) {
                decFps = fpsStat.round();
              } else if (v['framesDecoded'] is num && dt > 0.2) {
                final totalFrames = (v['framesDecoded'] as num).toInt();
                if (totalFrames >= _lastDecodedFrames && _lastDecodedFrames > 0) {
                  decFps = ((totalFrames - _lastDecodedFrames) / dt).round();
                }
                _lastDecodedFrames = totalFrames;
              }
              if (v['bytesReceived'] is num && dt > 0.2) {
                final totalBytes = (v['bytesReceived'] as num).toInt();
                if (totalBytes >= _lastBytesReceived && _lastBytesReceived > 0) {
                  rxBitrateKbps = (((totalBytes - _lastBytesReceived) * 8) / (dt * 1000.0)).round();
                }
                _lastBytesReceived = totalBytes;
              }
              if (v['packetsReceived'] is num || v['packetsLost'] is num) {
                final pRecv = (v['packetsReceived'] as num? ?? 0).toInt();
                final pLost = (v['packetsLost'] as num? ?? 0).toInt();
                final dRecv = pRecv - _lastPacketsReceived;
                final dLost = pLost - _lastPacketsLost;
                if (dRecv + dLost > 0 && _lastPacketsReceived > 0) {
                  lossPct = (dLost.clamp(0, 1000000) / (dRecv + dLost)) * 100.0;
                }
                _lastPacketsReceived = pRecv;
                _lastPacketsLost = pLost;
              }
              if (v['frameWidth'] is num && (v['frameWidth'] as num) > 0) {
                width = (v['frameWidth'] as num).toInt();
              }
              if (v['frameHeight'] is num && (v['frameHeight'] as num) > 0) {
                height = (v['frameHeight'] as num).toInt();
              }
              if (v['decoderImplementation'] is String && (v['decoderImplementation'] as String).isNotEmpty) {
                decImpl = v['decoderImplementation'] as String;
              }
            } else if (r.type == 'candidate-pair' &&
                (v['nominated'] == true || v['state'] == 'succeeded')) {
              final rttSec = v['currentRoundTripTime'];
              if (rttSec is num) {
                rttMs = (rttSec * 1000).round();
              }
              chosenLocalId ??= v['localCandidateId'] as String?;
              chosenRemoteId ??= v['remoteCandidateId'] as String?;
            }
          }
          String? nextPathLabel;
          final localType = chosenLocalId != null ? candidatesById[chosenLocalId] : null;
          final remoteType = chosenRemoteId != null ? candidatesById[chosenRemoteId] : null;
          if (localType == 'relay' || remoteType == 'relay') {
            nextPathLabel = 'TURN Relay';
          } else if (localType == 'srflx' || remoteType == 'srflx') {
            nextPathLabel = 'P2P STUN';
          } else if (localType == 'host' || remoteType == 'host') {
            nextPathLabel = 'LAN Direct';
          }
          _lastStatsTime = now;
          final nextW = width ?? state.width;
          final nextH = height ?? state.height;
          final nextFps = decFps ?? state.decoderFps;
          final nextRtt = rttMs ?? state.rttMs;
          final nextLoss = lossPct ?? state.lossPercent;
          final nextBitrate = (rxBitrateKbps != null && rxBitrateKbps > 0) ? rxBitrateKbps : state.bitrateKbps;
          if (decFps != null || width != null || height != null || rttMs != null || rxBitrateKbps != null || lossPct != null || nextPathLabel != null) {
            debugPrint(
              '[AnyRemote] Stats: ${nextW}x$nextH decFps=$nextFps hostFps=${state.fps} '
              'rxKbps=${rxBitrateKbps ?? 0} encCapKbps=${state.bitrateKbps} '
              'loss=${nextLoss.toStringAsFixed(1)}% rtt=${nextRtt}ms path=${nextPathLabel ?? state.pathLabel} dec=${decImpl ?? "unknown"}',
            );
            state = state.copyWith(
              decoderFps: nextFps,
              width: nextW,
              height: nextH,
              rttMs: nextRtt,
              lossPercent: nextLoss,
              bitrateKbps: nextBitrate,
              pathLabel: nextPathLabel,
            );
          }
      } catch (_) {}
    });
  }

  Future<void> _preferH264Codec(RTCRtpTransceiver transceiver) async {
    try {
      final caps = await getRtpReceiverCapabilities('video');
      final codecs = caps.codecs ?? const <RTCRtpCodecCapability>[];
      final h264 = codecs.where((c) => c.mimeType.toLowerCase() == 'video/h264').toList();
      if (h264.isNotEmpty) {
        await transceiver.setCodecPreferences(h264);
      }
    } catch (_) {}
  }

  // ---- Input Dispatch Methods ----

  void sendMouseAbs(int x, int y, {int buttonMask = MouseButtonMask.none}) {
    if (!state.isConnected) return;
    _mouseSeq = (_mouseSeq + 1) & 0xFFFFFFFF;
    final pkt = WireCodec.encode(MouseAbsMessage(
      x: x,
      y: y,
      buttonMask: buttonMask,
      sequence: _mouseSeq,
    ));
    _sendOnMouseMoveOrControl(pkt);
  }

  void sendMouseRel(int dx, int dy, {int buttonMask = MouseButtonMask.none}) {
    if (!state.isConnected) return;
    _mouseSeq = (_mouseSeq + 1) & 0xFFFFFFFF;
    final pkt = WireCodec.encode(MouseRelMessage(
      dx: dx,
      dy: dy,
      buttonMask: buttonMask,
      sequence: _mouseSeq,
    ));
    _sendOnMouseMoveOrControl(pkt);
  }

  void sendMouseButton({
    required int button,
    required bool isDown,
    int clicks = 1,
    int? x,
    int? y,
  }) {
    if (!state.isConnected) return;
    _sendOnControl(MouseButtonMessage(
      button: button,
      isDown: isDown,
      clicks: clicks,
      x: x,
      y: y,
    ));
  }

  void sendMouseClick({
    required int button,
    int clicks = 1,
    int? x,
    int? y,
  }) {
    if (!state.isConnected) return;
    for (var i = 0; i < clicks; i++) {
      sendMouseButton(button: button, isDown: true, clicks: 1, x: x, y: y);
      sendMouseButton(button: button, isDown: false, clicks: 1, x: x, y: y);
    }
  }

  void sendMouseWheel({int dx = 0, int dy = 0}) {
    if (!state.isConnected) return;
    _sendOnControl(MouseWheelMessage(dx: dx, dy: dy));
  }

  void sendKeyEvent(KeyEventMessage msg) {
    if (!state.isConnected) return;
    final keyTuple = (msg.virtualKey, msg.scanCode, msg.isExtended);
    if (msg.isDown) {
      _heldKeys.add(keyTuple);
    } else {
      _heldKeys.remove(keyTuple);
    }
    _sendOnControl(msg);
  }

  void tapKey({
    required int virtualKey,
    int scanCode = 0,
    bool isExtended = false,
    int modifiers = ModifierMask.none,
  }) {
    sendKeyEvent(KeyEventMessage(
      virtualKey: virtualKey,
      scanCode: scanCode,
      isDown: true,
      isExtended: isExtended,
      useScanCode: true,
      modifiers: modifiers,
    ));
    sendKeyEvent(KeyEventMessage(
      virtualKey: virtualKey,
      scanCode: scanCode,
      isDown: false,
      isExtended: isExtended,
      useScanCode: true,
      modifiers: modifiers,
    ));
  }

  void sendUnicodeText(String text) {
    if (!state.isConnected || text.isEmpty) return;
    _sendOnControl(UnicodeTextMessage(text));
  }

  void sendQualityRequest({required int maxHeight, required int fps, required bool auto}) {
    if (!state.isConnected) return;
    _sendOnControl(ControlJsonMessage(jsonEncode({
      'type': 'quality_request',
      'maxHeight': maxHeight,
      'fps': fps,
      'auto': auto,
    })));
  }

  void sendClipboardText(String text) {
    if (!state.isConnected || text.isEmpty) return;
    _sendOnControl(ControlJsonMessage(jsonEncode({
      'type': 'clipboard_sync',
      'text': text,
    })));
  }

  void requestKeyframe() {
    if (!state.isConnected) return;
    _sendOnControl(const ControlJsonMessage('{"type":"request_keyframe"}'));
  }

  void releaseAllHeldKeys() {
    if (_heldKeys.isEmpty) return;
    for (final k in _heldKeys.toList()) {
      _sendOnControl(KeyEventMessage(
        virtualKey: k.$1,
        scanCode: k.$2,
        isDown: false,
        isExtended: k.$3,
        useScanCode: true,
      ));
    }
    _heldKeys.clear();
  }

  void _sendOnControl(WireMessage msg) {
    final dc = _controlDc;
    if (dc == null || dc.state != RTCDataChannelState.RTCDataChannelOpen) return;
    dc.send(RTCDataChannelMessage.fromBinary(WireCodec.encode(msg)));
  }

  void _sendOnMouseMoveOrControl(Uint8List packet) {
    final moveDc = _mouseMoveDc;
    if (moveDc != null && moveDc.state == RTCDataChannelState.RTCDataChannelOpen) {
      moveDc.send(RTCDataChannelMessage.fromBinary(packet));
      return;
    }
    final ctrlDc = _controlDc;
    if (ctrlDc != null && ctrlDc.state == RTCDataChannelState.RTCDataChannelOpen) {
      ctrlDc.send(RTCDataChannelMessage.fromBinary(packet));
    }
  }

  Future<void> disconnect({bool intentional = true}) async {
    if (intentional) {
      _userDisconnected = true;
      final sig = _signaling;
      final id = _identity;
      final host = _host;
      if (sig != null && sig.isOpen && id != null && host != null && _sessionId.isNotEmpty) {
        try {
          await sig.sendEnvelope(SignalingEnvelope(
            type: 'session_terminate',
            fromDeviceId: id.deviceId,
            toDeviceId: host.hostId,
            sessionId: _sessionId,
            timestampUnix: DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000,
          ));
        } catch (_) {}
      }
    }
    releaseAllHeldKeys();
    await _cleanupConnectionOnly();
    if (intentional) {
      state = RemoteSessionState(
        phase: SessionPhase.disconnected,
        host: _host,
        statusText: 'Disconnected',
      );
    }
  }

  void _cancelNegotiationTimers() {
    _answerHintTimer?.cancel();
    _answerHintTimer = null;
    _answerTimeoutTimer?.cancel();
    _answerTimeoutTimer = null;
  }

  Future<void> _cleanupConnectionOnly() async {
    _cancelNegotiationTimers();
    _statsTimer?.cancel();
    _statsTimer = null;
    await _sigSub?.cancel();
    _sigSub = null;
    try {
      await _controlDc?.close();
    } catch (_) {}
    _controlDc = null;
    try {
      await _mouseMoveDc?.close();
    } catch (_) {}
    _mouseMoveDc = null;
    try {
      await _pc?.close();
    } catch (_) {}
    _pc = null;
    try {
      await _signaling?.dispose();
    } catch (_) {}
    _signaling = null;
    if (_rendererInitialized) {
      try {
        renderer.srcObject = null;
      } catch (_) {}
    }
    try {
      await WakelockPlus.disable();
    } catch (_) {}
  }

  Future<void> _cleanupEverything() async {
    await disconnect(intentional: true);
    if (_rendererInitialized) {
      _rendererInitialized = false;
      try {
        await renderer.dispose();
      } catch (_) {}
    }
  }

  static bool hasTurnServerConfig(List<Map<String, dynamic>> iceServers) {
    for (final s in iceServers) {
      final urls = s['urls'];
      if (urls is String && RegExp(r'^turns?:', caseSensitive: false).hasMatch(urls)) {
        return true;
      }
      if (urls is List &&
          urls.any((u) => u is String && RegExp(r'^turns?:', caseSensitive: false).hasMatch(u))) {
        return true;
      }
    }
    return false;
  }

  static String classifyConnectionError(String raw, {required bool hasTurnServer}) {
    final lower = raw.toLowerCase();
    if (lower.contains('peer_offline') || lower.contains('target_unavailable') || lower.contains('offline')) {
      return 'Host offline — Windows Host is not connected to signaling.';
    }
    if (lower.contains('no_trust_link') || lower.contains('not paired') || lower.contains('unpaired')) {
      return 'Pairing required / Device not trusted — pair this device with the Windows Host first.';
    }
    if (lower.contains('socketexception') || lower.contains('connection refused') || lower.contains('timed out')) {
      return 'Server unavailable — check LAN Wi-Fi / signaling URL and ensure the PC host is reachable.';
    }
    if ((lower.contains('webrtc') || lower.contains('ice')) && !hasTurnServer) {
      return 'TURN relay required but unavailable — direct P2P/STUN could not connect and no TURN server is active.';
    }
    return raw;
  }

  static String? extractDtlsFingerprint(String sdp) {
    final m = RegExp(r'a=fingerprint:sha-256\s+([0-9A-Fa-f:]+)', caseSensitive: false).firstMatch(sdp);
    if (m == null) return null;
    return 'sha-256 ${m.group(1)!.toUpperCase()}';
  }

  static String normalizeDtlsFingerprint(String fp) {
    return fp.trim().toLowerCase().replaceFirst(RegExp(r'^sha-256\s+'), '');
  }

  static String _generateSessionId() {
    final rng = math.Random.secure();
    final bytes = List<int>.generate(16, (_) => rng.nextInt(256));
    return hexEncode(bytes);
  }
}
