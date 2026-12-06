import 'dart:convert';
import 'dart:typed_data';
import 'package:cryptography/cryptography.dart';
import 'base_codecs.dart';
import 'hpke_envelope.dart';

class DeviceIdentity {
  static final Ed25519 _ed25519 = Ed25519();
  static final X25519 _x25519 = X25519();
  static final Sha256 _sha256 = Sha256();
  static final Uint8List _signalingInfo = Uint8List.fromList(utf8.encode('anyremote-signaling-v1'));

  final String deviceId;
  final Uint8List ed25519PrivateKey;
  final Uint8List ed25519PublicKey;
  final Uint8List x25519PrivateKey;
  final Uint8List x25519PublicKey;

  DeviceIdentity._({
    required this.deviceId,
    required this.ed25519PrivateKey,
    required this.ed25519PublicKey,
    required this.x25519PrivateKey,
    required this.x25519PublicKey,
  });

  String get ed25519PubB64Url => toBase64Url(ed25519PublicKey);
  String get x25519PubB64Url => toBase64Url(x25519PublicKey);

  static Future<DeviceIdentity> generate({String prefix = 'MOB'}) async {
    final edPair = await _ed25519.newKeyPair();
    final edPriv = Uint8List.fromList(await edPair.extractPrivateKeyBytes());
    final edPub = Uint8List.fromList((await edPair.extractPublicKey()).bytes);

    final xPair = await _x25519.newKeyPair();
    final xPriv = Uint8List.fromList(await xPair.extractPrivateKeyBytes());
    final xPub = Uint8List.fromList((await xPair.extractPublicKey()).bytes);

    final deviceId = await deriveDeviceId(edPub, prefix: prefix);
    return DeviceIdentity._(
      deviceId: deviceId,
      ed25519PrivateKey: edPriv,
      ed25519PublicKey: edPub,
      x25519PrivateKey: xPriv,
      x25519PublicKey: xPub,
    );
  }

  static Future<DeviceIdentity> fromSerializedKeys({
    required Uint8List ed25519PrivateKey,
    required Uint8List ed25519PublicKey,
    required Uint8List x25519PrivateKey,
    required Uint8List x25519PublicKey,
    String prefix = 'MOB',
  }) async {
    final deviceId = await deriveDeviceId(ed25519PublicKey, prefix: prefix);
    return DeviceIdentity._(
      deviceId: deviceId,
      ed25519PrivateKey: ed25519PrivateKey,
      ed25519PublicKey: ed25519PublicKey,
      x25519PrivateKey: x25519PrivateKey,
      x25519PublicKey: x25519PublicKey,
    );
  }

  Map<String, String> toJsonMap() => {
        'deviceId': deviceId,
        'edPriv': base64Encode(ed25519PrivateKey),
        'edPub': base64Encode(ed25519PublicKey),
        'xPriv': base64Encode(x25519PrivateKey),
        'xPub': base64Encode(x25519PublicKey),
      };

  static Future<DeviceIdentity> fromJsonMap(Map<String, dynamic> map) {
    return fromSerializedKeys(
      ed25519PrivateKey: base64Decode(map['edPriv'] as String),
      ed25519PublicKey: base64Decode(map['edPub'] as String),
      x25519PrivateKey: base64Decode(map['xPriv'] as String),
      x25519PublicKey: base64Decode(map['xPub'] as String),
    );
  }

  static Future<String> deriveDeviceId(Uint8List ed25519PublicKey, {String prefix = 'MOB'}) async {
    final hash = await _sha256.hash(ed25519PublicKey);
    return crockfordDeviceId(hash.bytes, prefix: prefix);
  }

  Future<Uint8List> sign(List<int> message) async {
    final keyPair = SimpleKeyPairData(
      ed25519PrivateKey,
      publicKey: SimplePublicKey(ed25519PublicKey, type: KeyPairType.ed25519),
      type: KeyPairType.ed25519,
    );
    final sig = await _ed25519.sign(message, keyPair: keyPair);
    return Uint8List.fromList(sig.bytes);
  }

  Future<String> signBase64Url(String utf8Message) async {
    final sig = await sign(utf8.encode(utf8Message));
    return toBase64Url(sig);
  }

  static Future<bool> verify({
    required Uint8List ed25519PublicKey,
    required List<int> message,
    required List<int> signature,
  }) async {
    if (ed25519PublicKey.length != 32 || signature.length != 64) {
      return false;
    }
    try {
      return await _ed25519.verify(
        message,
        signature: Signature(
          signature,
          publicKey: SimplePublicKey(ed25519PublicKey, type: KeyPairType.ed25519),
        ),
      );
    } catch (_) {
      return false;
    }
  }

  Future<Uint8List> sealEnvelope({
    required Uint8List peerX25519PublicKey,
    required Uint8List plaintext,
    Uint8List? aad,
  }) {
    return HpkeEnvelope.sealBase(
      recipientPublicKey: peerX25519PublicKey,
      plaintext: plaintext,
      info: _signalingInfo,
      aad: aad,
    );
  }

  Future<Uint8List> openEnvelope({
    required Uint8List sealedEnvelope,
    Uint8List? aad,
  }) {
    return HpkeEnvelope.openBase(
      recipientPrivateKey: x25519PrivateKey,
      recipientPublicKey: x25519PublicKey,
      sealedEnvelope: sealedEnvelope,
      info: _signalingInfo,
      aad: aad,
    );
  }

  /// Deterministic 6-digit Short Auth String matching Windows PairingManager.ComputeShortAuthString.
  static Future<String> computeShortAuthString({
    required Uint8List hostEd25519PublicKey,
    required Uint8List clientEd25519PublicKey,
    required Uint8List sharedSecretBytes,
  }) async {
    final prefix = utf8.encode('anyremote-sas-v1');
    final buf = Uint8List(
      prefix.length + hostEd25519PublicKey.length + clientEd25519PublicKey.length + sharedSecretBytes.length,
    );
    var pos = 0;
    buf.setRange(pos, pos + prefix.length, prefix);
    pos += prefix.length;
    buf.setRange(pos, pos + hostEd25519PublicKey.length, hostEd25519PublicKey);
    pos += hostEd25519PublicKey.length;
    buf.setRange(pos, pos + clientEd25519PublicKey.length, clientEd25519PublicKey);
    pos += clientEd25519PublicKey.length;
    buf.setRange(pos, pos + sharedSecretBytes.length, sharedSecretBytes);

    final digest = await _sha256.hash(buf);
    final bd = ByteData.sublistView(Uint8List.fromList(digest.bytes));
    final code = bd.getUint32(0, Endian.big) % 1000000;
    return code.toString().padLeft(6, '0');
  }
}
