import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:flutter_test/flutter_test.dart';
import 'package:anyremote_mobile/core/config/connectivity_config.dart';
import 'package:anyremote_mobile/core/crypto/base_codecs.dart';
import 'package:anyremote_mobile/core/crypto/device_identity.dart';
import 'package:anyremote_mobile/core/network/lan_signaling_client.dart';
import 'package:anyremote_mobile/core/protocol/signaling_messages.dart';
import 'package:anyremote_mobile/core/webrtc/remote_session_controller.dart';

void main() {
  test('DeviceIdentity Crockford ID matches Sara signaling server vector', () async {
    final pub = Uint8List.fromList(List<int>.generate(32, (i) => i));
    final pcId = await DeviceIdentity.deriveDeviceId(pub, prefix: 'PC');
    final mobId = await DeviceIdentity.deriveDeviceId(pub, prefix: 'MOB');

    expect(pcId, 'PC-CC6W-TAB6');
    expect(mobId, 'MOB-CC6W-TAB6');
  });

  test('SignalingEnvelope completes Sara register -> auth_challenge -> auth_response -> auth_ok WebSocket flow', () async {
    final mobileId = await DeviceIdentity.generate(prefix: 'MOB');

    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    addTearDown(() => server.close(force: true));

    server.transform(WebSocketTransformer()).listen((WebSocket ws) async {
      await for (final raw in ws) {
        final msg = SignalingEnvelope.fromJson(jsonDecode(raw as String) as Map<String, dynamic>);
        if (msg.type == 'register') {
          expect(msg.fromDeviceId, mobileId.deviceId);
          ws.add(jsonEncode(SignalingEnvelope(
            type: 'auth_challenge',
            nonce: 'sara-dart-nonce-1',
            timestampUnix: DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000,
          ).toJson()));
        } else if (msg.type == 'auth_response') {
          expect(msg.nonce, 'sara-dart-nonce-1');
          final authString = 'auth|${mobileId.deviceId}|${msg.nonce}|${msg.timestampUnix}';
          final verified = await DeviceIdentity.verify(
            ed25519PublicKey: mobileId.ed25519PublicKey,
            message: utf8.encode(authString),
            signature: fromBase64Url(msg.signatureBase64Url!),
          );
          expect(verified, isTrue);

          ws.add(jsonEncode(SignalingEnvelope(
            type: 'auth_ok',
            toDeviceId: mobileId.deviceId,
            iceServers: const [],
            timestampUnix: DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000,
          ).toJson()));
        }
      }
    });

    final client = await WebSocket.connect('ws://127.0.0.1:${server.port}/ws');
    addTearDown(() => client.close());

    final authOkFuture = client.firstWhere((raw) {
      final env = SignalingEnvelope.fromJson(jsonDecode(raw as String) as Map<String, dynamic>);
      if (env.type == 'auth_challenge') {
        final ts = DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000;
        mobileId.signBase64Url('auth|${mobileId.deviceId}|${env.nonce}|$ts').then((sig) {
          client.add(jsonEncode(SignalingEnvelope(
            type: 'auth_response',
            fromDeviceId: mobileId.deviceId,
            nonce: env.nonce,
            signatureBase64Url: sig,
            timestampUnix: ts,
          ).toJson()));
        });
        return false;
      }
      return env.type == 'auth_ok';
    });

    client.add(jsonEncode(SignalingEnvelope(
      type: 'register',
      fromDeviceId: mobileId.deviceId,
      plainPayloadJson: jsonEncode({
        'deviceId': mobileId.deviceId,
        'deviceName': 'Flutter-Test-Phone',
        'platform': 'android',
        'ed25519Pub': mobileId.ed25519PubB64Url,
        'x25519Pub': mobileId.x25519PubB64Url,
      }),
      timestampUnix: DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000,
    ).toJson()));

    final authOkRaw = await authOkFuture.timeout(const Duration(seconds: 5));
    final authOk = SignalingEnvelope.fromJson(jsonDecode(authOkRaw as String) as Map<String, dynamic>);
    expect(authOk.type, 'auth_ok');
    expect(authOk.toDeviceId, mobileId.deviceId);
  });

  test('ConnectivityProfile enforces wss:// for cloud environments and merges TURN/STUN descriptors', () {
    expect(ConnectivityProfile.lanOnly().usesCloudSignaling, isFalse);
    expect(ConnectivityProfile.localDev().cloudSignalingUrl, 'ws://127.0.0.1:8787/ws');
    expect(
      () => ConnectivityProfile.production(wssUrl: 'ws://insecure.example.com/ws'),
      throwsArgumentError,
    );

    final prod = ConnectivityProfile.production(
      wssUrl: 'wss://signal.example.com/ws',
      stunUrls: const ['stun:stun.example.com:3478'],
    );
    expect(prod.usesCloudSignaling, isTrue);

    final merged = prod.buildWebRtcIceServers(const [
      IceServerDescriptor(
        urls: ['turns:turn.example.com:5349?transport=tcp'],
        username: '1796600000:sess1',
        credential: 'hmac-cred',
      ),
    ]);
    expect(merged.length, 2);
    expect(merged.first['urls'], 'turns:turn.example.com:5349?transport=tcp');
    expect(merged.first['username'], '1796600000:sess1');
    expect(merged.last['urls'], 'stun:stun.example.com:3478');
  });

  test('LanSignalingClient.connectCloudAndAuthenticate pins TrustedHost keys cleanly', () async {
    final hostId = await DeviceIdentity.generate(prefix: 'PC');
    final mobileId = await DeviceIdentity.generate(prefix: 'MOB');

    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    addTearDown(() => server.close(force: true));

    server.transform(WebSocketTransformer()).listen((WebSocket ws) async {
      await for (final raw in ws) {
        final msg = SignalingEnvelope.fromJson(jsonDecode(raw as String) as Map<String, dynamic>);
        if (msg.type == 'register') {
          ws.add(jsonEncode(SignalingEnvelope(
            type: 'auth_challenge',
            nonce: 'cloud-nonce-99',
            timestampUnix: DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000,
          ).toJson()));
        } else if (msg.type == 'auth_response') {
          ws.add(jsonEncode(SignalingEnvelope(
            type: 'auth_ok',
            toDeviceId: mobileId.deviceId,
            timestampUnix: DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000,
          ).toJson()));
        }
      }
    });

    final sigClient = LanSignalingClient(mobileId);
    addTearDown(() => sigClient.dispose());

    final pinned = await sigClient.connectCloudAndAuthenticate(
      wsUrl: 'ws://127.0.0.1:${server.port}/ws',
      targetHostId: hostId.deviceId,
      targetHostName: 'Office-PC',
      targetHostEd25519Pub: hostId.ed25519PublicKey,
      targetHostX25519Pub: hostId.x25519PublicKey,
    );

    expect(pinned.hostId, hostId.deviceId);
    expect(pinned.hostEd25519Pub, hostId.ed25519PublicKey);
    expect(sigClient.isOpen, isTrue);
  });

  test('RemoteSessionController classifies TURN absence and LAN/server failures accurately', () {
    final stunOnly = ConnectivityProfile.localDev(stunUrls: const ['stun:stun.l.google.com:19302'])
        .buildWebRtcIceServers();
    expect(RemoteSessionController.hasTurnServerConfig(stunOnly), isFalse);
    expect(
      RemoteSessionController.classifyConnectionError('WebRTC ICE connection failed.', hasTurnServer: false),
      contains('TURN relay required but unavailable'),
    );
    expect(
      RemoteSessionController.classifyConnectionError('SocketException: Connection refused', hasTurnServer: false),
      contains('Server unavailable'),
    );
  });
}
