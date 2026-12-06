import 'dart:convert';
import 'dart:typed_data';
import '../crypto/base_codecs.dart';
import '../crypto/device_identity.dart';

class PairingUriData {
  final String hostId;
  final String hostName;
  final Uint8List hostEd25519Pub;
  final Uint8List hostX25519Pub;
  final String pairingSecretB64Url;
  final String manualCode;
  final int expiresUnix;
  final String signalingUrl;
  final Uint8List signature;

  const PairingUriData({
    required this.hostId,
    required this.hostName,
    required this.hostEd25519Pub,
    required this.hostX25519Pub,
    required this.pairingSecretB64Url,
    required this.manualCode,
    required this.expiresUnix,
    required this.signalingUrl,
    required this.signature,
  });

  bool get isExpired => DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000 > expiresUnix;

  static Future<PairingUriData> parseAndVerify(String rawUri) async {
    final uri = Uri.tryParse(rawUri.trim());
    if (uri == null || uri.scheme != 'anyremote' || uri.host != 'pair') {
      throw const FormatException('Not an AnyRemote pairing QR code.');
    }

    final q = uri.queryParameters;
    if (q['v'] != '1') {
      throw FormatException('Unsupported pairing version: ${q['v'] ?? 'missing'}');
    }

    final hostId = q['hid'] ?? '';
    final hostName = q['hname'] ?? 'Windows PC';
    final hpub = q['hpub'] ?? '';
    final hxpub = q['hxpub'] ?? '';
    final code = q['code'] ?? '';
    final mcode = q['mcode'] ?? '';
    final expStr = q['exp'] ?? '';
    final ctrl = q['ctrl'] ?? '';
    final sigStr = q['sig'] ?? '';

    final expUnix = int.tryParse(expStr);
    if (hostId.isEmpty || hpub.isEmpty || hxpub.isEmpty || code.isEmpty || expUnix == null || sigStr.isEmpty) {
      throw const FormatException('Pairing QR code is missing required fields.');
    }

    final edPub = fromBase64Url(hpub);
    final xPub = fromBase64Url(hxpub);
    final sig = fromBase64Url(sigStr);

    // Match host PairingManager.cs line 62: $"v1|{identity.DeviceId}|{hpub}|{hxpub}|{secretB64Url}|{expUnix}|{signalingUrl}"
    final signedPayload = 'v1|$hostId|$hpub|$hxpub|$code|$expUnix|$ctrl';
    final sigValid = await DeviceIdentity.verify(
      ed25519PublicKey: edPub,
      message: utf8.encode(signedPayload),
      signature: sig,
    );
    if (!sigValid) {
      throw const FormatException('Host QR Ed25519 signature verification failed.');
    }

    final derivedHostId = await DeviceIdentity.deriveDeviceId(edPub, prefix: 'PC');
    if (derivedHostId.toUpperCase() != hostId.toUpperCase()) {
      throw const FormatException('Host device ID does not match public key.');
    }

    return PairingUriData(
      hostId: hostId,
      hostName: hostName,
      hostEd25519Pub: edPub,
      hostX25519Pub: xPub,
      pairingSecretB64Url: code,
      manualCode: mcode,
      expiresUnix: expUnix,
      signalingUrl: ctrl,
      signature: sig,
    );
  }
}
