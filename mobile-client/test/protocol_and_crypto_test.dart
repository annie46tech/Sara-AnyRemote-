import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:flutter_test/flutter_test.dart';
import 'package:anyremote_mobile/core/crypto/base_codecs.dart';
import 'package:anyremote_mobile/core/crypto/device_identity.dart';
import 'package:anyremote_mobile/core/crypto/hpke_envelope.dart';
import 'package:anyremote_mobile/core/network/mdns_discovery.dart';
import 'package:anyremote_mobile/core/protocol/pairing_uri.dart';
import 'package:anyremote_mobile/core/protocol/wire_codec.dart';
import 'package:anyremote_mobile/core/protocol/wire_messages.dart';

void main() {
  test('WireCodec matches canonical shared test vectors from C# host', () {
    final candidates = [
      File('../shared/protocol/test-vectors/wire-vectors.json'),
      File('../../shared/protocol/test-vectors/wire-vectors.json'),
      File('g:/Anydesk/shared/protocol/test-vectors/wire-vectors.json'),
    ];
    final file = candidates.firstWhere((f) => f.existsSync());
    final doc = jsonDecode(file.readAsStringSync()) as Map<String, dynamic>;
    final vectors = doc['vectors'] as List<dynamic>;

    for (final raw in vectors) {
      final v = raw as Map<String, dynamic>;
      final expectedHex = (v['hex'] as String).toLowerCase();
      final type = v['type'] as String;

      late final WireMessage msg;
      switch (type) {
        case 'MouseAbs':
          msg = MouseAbsMessage(
            x: v['x'] as int,
            y: v['y'] as int,
            buttonMask: v['buttonMask'] as int,
            sequence: v['seq'] as int,
          );
          break;
        case 'MouseRel':
          msg = MouseRelMessage(
            dx: v['dx'] as int,
            dy: v['dy'] as int,
            buttonMask: v['buttonMask'] as int,
            sequence: v['seq'] as int,
          );
          break;
        case 'MouseButton':
          final hasCoords = v['hasNormalizedCoords'] as bool? ?? false;
          msg = MouseButtonMessage(
            button: v['button'] as int,
            isDown: v['isDown'] as bool,
            clicks: v['clickCount'] as int,
            x: hasCoords ? v['x'] as int : null,
            y: hasCoords ? v['y'] as int : null,
          );
          break;
        case 'MouseWheel':
          msg = MouseWheelMessage(dx: v['dx'] as int, dy: v['dy'] as int);
          break;
        case 'KeyEvent':
          msg = KeyEventMessage(
            virtualKey: v['virtualKey'] as int,
            scanCode: v['scanCode'] as int,
            isDown: v['isDown'] as bool,
            isExtended: v['isExtended'] as bool,
            useScanCode: v['useScanCode'] as bool,
            modifiers: v['modifiers'] as int,
          );
          break;
        case 'UnicodeText':
          msg = UnicodeTextMessage(v['text'] as String);
          break;
        default:
          fail('Unhandled vector type: $type');
      }

      final encoded = WireCodec.encode(msg);
      expect(hexEncode(encoded), expectedHex, reason: 'Encoding mismatch on ${v['name']}');

      final decoded = WireCodec.decode(hexDecode(expectedHex));
      expect(hexEncode(WireCodec.encode(decoded)), expectedHex, reason: 'Decode roundtrip mismatch on ${v['name']}');
    }
  });

  test('WireCodec encodes and decodes TelemetryMessage and ControlJsonMessage', () {
    const tele = TelemetryMessage(
      width: 1920,
      height: 1080,
      fps: 60,
      lossPercentX10: 5,
      bitrateKbps: 8500,
      rttMs: 12,
      encodeTimeUsX10: 320,
      isHardwareEncoder: true,
      isHevc: false,
    );
    final teleDecoded = WireCodec.decode(WireCodec.encode(tele)) as TelemetryMessage;
    expect(teleDecoded.width, 1920);
    expect(teleDecoded.height, 1080);
    expect(teleDecoded.fps, 60);
    expect(teleDecoded.lossPercent, closeTo(0.5, 0.001));
    expect(teleDecoded.bitrateKbps, 8500);
    expect(teleDecoded.rttMs, 12);
    expect(teleDecoded.isHardwareEncoder, isTrue);
    expect(teleDecoded.isHevc, isFalse);

    const ctrl = ControlJsonMessage('{"type":"session_ready"}');
    final ctrlDecoded = WireCodec.decode(WireCodec.encode(ctrl)) as ControlJsonMessage;
    expect(ctrlDecoded.json, '{"type":"session_ready"}');
  });

  test('RFC 9180 Appendix A.2 DHKEM(X25519, HKDF-SHA256) matches official test vector', () async {
    final skEm = hexDecode('f4ec9b33b792c372c1d2c2063507b684ef925b8c75a42dbcbf57d63ccd381600');
    final pkEm = hexDecode('1afa08d3dec047a643885163f1180476fa7ddb54c6a8029ea33f95796bf2ac4a');
    final pkRm = hexDecode('4310ee97d88cc1f088a5576c77ab0cf5c3ac797f3d95139c6c84b5429c59662a');
    const expectedSharedSecretHex = '0bbe78490412b4bbea4812666f7916932b828bba79942424abb65244930d69a7';

    final actual = await HpkeEnvelope.deriveKemSharedSecret(
      senderEphemeralPrivateKey: skEm,
      senderEphemeralPublicKey: pkEm,
      recipientPublicKey: pkRm,
    );
    expect(hexEncode(actual), expectedSharedSecretHex);
  });

  test('DeviceIdentity Ed25519 sign/verify, HPKE seal/open, SAS, and QR URI verification', () async {
    final host = await DeviceIdentity.generate(prefix: 'PC');
    final mob = await DeviceIdentity.generate(prefix: 'MOB');

    expect(host.deviceId, startsWith('PC-'));
    expect(host.deviceId.length, 12);
    expect(mob.deviceId, startsWith('MOB-'));
    expect(mob.deviceId.length, 13);

    // HPKE seal + open + wrong AAD check
    final aad = Uint8List.fromList(utf8.encode('sess-1'));
    final plain = Uint8List.fromList(utf8.encode('v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\n'));
    final sealed = await mob.sealEnvelope(
      peerX25519PublicKey: host.x25519PublicKey,
      plaintext: plain,
      aad: aad,
    );
    final opened = await host.openEnvelope(sealedEnvelope: sealed, aad: aad);
    expect(opened, plain);

    await expectLater(
      host.openEnvelope(sealedEnvelope: sealed, aad: Uint8List.fromList(utf8.encode('wrong'))),
      throwsA(anything),
    );

    // Build and verify QR URI matching Windows PairingManager format
    final exp = DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000 + 120;
    const code = 'AAAAAAAAAAAAAAAAAAAAAA';
    const ctrl = 'ws://192.168.1.50:47832/ws';
    final signedPayload = 'v1|${host.deviceId}|${host.ed25519PubB64Url}|${host.x25519PubB64Url}|$code|$exp|$ctrl';
    final sig = await host.signBase64Url(signedPayload);

    final qrUri =
        'anyremote://pair?v=1&hid=${Uri.encodeComponent(host.deviceId)}'
        '&hname=${Uri.encodeComponent("Workstation")}'
        '&hpub=${host.ed25519PubB64Url}&hxpub=${host.x25519PubB64Url}'
        '&code=$code&mcode=123456&exp=$exp&ctrl=${Uri.encodeComponent(ctrl)}&sig=$sig';

    final parsed = await PairingUriData.parseAndVerify(qrUri);
    expect(parsed.hostId, host.deviceId);
    expect(parsed.hostName, 'Workstation');
    expect(parsed.signalingUrl, ctrl);
    expect(parsed.manualCode, '123456');

    final tampered = qrUri.replaceFirst('Workstation', 'EvilPC').replaceFirst('47832', '9999');
    await expectLater(PairingUriData.parseAndVerify(tampered), throwsFormatException);

    final sas1 = await DeviceIdentity.computeShortAuthString(
      hostEd25519PublicKey: host.ed25519PublicKey,
      clientEd25519PublicKey: mob.ed25519PublicKey,
      sharedSecretBytes: utf8.encode(code),
    );
    expect(sas1.length, 6);
    expect(int.tryParse(sas1), isNotNull);
  });

  test('MdnsDiscoveryService parses Windows host announcement packet cleanly', () {
    // Build a valid DNS response packet structured identically to MdnsAdvertiser.cs
    final out = BytesBuilder();
    void writeU16(int v) => out.add([(v >> 8) & 0xFF, v & 0xFF]);
    void writeU32(int v) => out.add([(v >> 24) & 0xFF, (v >> 16) & 0xFF, (v >> 8) & 0xFF, v & 0xFF]);
    void writeName(String n) {
      for (final p in n.split('.').where((e) => e.isNotEmpty)) {
        final b = utf8.encode(p);
        out.addByte(b.length);
        out.add(b);
      }
      out.addByte(0);
    }

    const instance = 'PC-ABCD-1234._anyremote._tcp.local';
    const target = 'PC-ABCD-1234.local';

    writeU16(0);
    writeU16(0x8400);
    writeU16(0);
    writeU16(4);
    writeU16(0);
    writeU16(0);

    // PTR
    writeName('_anyremote._tcp.local');
    writeU16(12);
    writeU16(1);
    writeU32(120);
    final ptrData = BytesBuilder();
    for (final p in instance.split('.')) {
      final b = utf8.encode(p);
      ptrData.addByte(b.length);
      ptrData.add(b);
    }
    ptrData.addByte(0);
    final ptrBytes = ptrData.toBytes();
    writeU16(ptrBytes.length);
    out.add(ptrBytes);

    // SRV
    writeName(instance);
    writeU16(33);
    writeU16(0x8001);
    writeU32(120);
    final tgtData = BytesBuilder();
    for (final p in target.split('.')) {
      final b = utf8.encode(p);
      tgtData.addByte(b.length);
      tgtData.add(b);
    }
    tgtData.addByte(0);
    final tgtBytes = tgtData.toBytes();
    writeU16(6 + tgtBytes.length);
    writeU16(0);
    writeU16(0);
    writeU16(47832);
    out.add(tgtBytes);

    // TXT
    writeName(instance);
    writeU16(16);
    writeU16(0x8001);
    writeU32(120);
    final t1 = utf8.encode('id=PC-ABCD-1234');
    final t2 = utf8.encode('name=MyDesktop');
    final t3 = utf8.encode('ws=47832');
    writeU16(3 + t1.length + t2.length + t3.length);
    out.addByte(t1.length);
    out.add(t1);
    out.addByte(t2.length);
    out.add(t2);
    out.addByte(t3.length);
    out.add(t3);

    // A
    writeName(target);
    writeU16(1);
    writeU16(0x8001);
    writeU32(120);
    writeU16(4);
    out.add([192, 168, 1, 50]);

    final discovered = MdnsDiscoveryService.parseMdnsPacket(out.toBytes());
    expect(discovered, isNotNull);
    expect(discovered!.hostId, 'PC-ABCD-1234');
    expect(discovered.hostName, 'MyDesktop');
    expect(discovered.ipAddress, '192.168.1.50');
    expect(discovered.wsPort, 47832);
    expect(discovered.wsUrl, 'ws://192.168.1.50:47832/ws');
  });
}
