import 'dart:convert';
import 'dart:typed_data';
import 'package:cryptography/cryptography.dart';

/// Standardized RFC 9180 HPKE Base Mode implementation matching host-windows HpkeEnvelope.cs:
/// KEM = DHKEM(X25519, HKDF-SHA256) (0x0020),
/// KDF = HKDF-SHA256 (0x0001),
/// AEAD = ChaCha20Poly1305 (0x0003).
/// Wire format: [32-byte enc][ciphertext][16-byte tag].
class HpkeEnvelope {
  HpkeEnvelope._();

  static const int encSize = 32;
  static const int tagSize = 16;

  static final Uint8List _versionPrefix = Uint8List.fromList(ascii.encode('HPKE-v1'));
  static final Uint8List _kemSuiteId = Uint8List.fromList([0x4B, 0x45, 0x4D, 0x00, 0x20]);
  static final Uint8List _hpkeSuiteId = Uint8List.fromList([
    0x48, 0x50, 0x4B, 0x45, 0x00, 0x20, 0x00, 0x01, 0x00, 0x03,
  ]);
  static final Uint8List _eaePrkLabel = Uint8List.fromList(ascii.encode('eae_prk'));
  static final Uint8List _sharedSecretLabel = Uint8List.fromList(ascii.encode('shared_secret'));
  static final Uint8List _pskIdHashLabel = Uint8List.fromList(ascii.encode('psk_id_hash'));
  static final Uint8List _infoHashLabel = Uint8List.fromList(ascii.encode('info_hash'));
  static final Uint8List _secretLabel = Uint8List.fromList(ascii.encode('secret'));
  static final Uint8List _keyLabel = Uint8List.fromList(ascii.encode('key'));
  static final Uint8List _baseNonceLabel = Uint8List.fromList(ascii.encode('base_nonce'));

  static final X25519 _x25519 = X25519();
  static final Hmac _hmacSha256 = Hmac.sha256();
  static final Chacha20 _aead = Chacha20.poly1305Aead();

  static Future<Uint8List> sealBase({
    required Uint8List recipientPublicKey,
    required Uint8List plaintext,
    Uint8List? info,
    Uint8List? aad,
  }) async {
    if (recipientPublicKey.length != 32) {
      throw ArgumentError('Recipient X25519 public key must be 32 bytes.');
    }

    final ephKeyPair = await _x25519.newKeyPair();
    final ephPub = await ephKeyPair.extractPublicKey();
    final enc = Uint8List.fromList(ephPub.bytes);

    final sharedSecret = await _deriveKemSharedSecretWithKeyPair(
      senderKeyPair: ephKeyPair,
      enc: enc,
      recipientPublicKey: recipientPublicKey,
    );

    final ks = await _keyScheduleBase(sharedSecret, info ?? Uint8List(0));
    final secretBox = await _aead.encrypt(
      plaintext,
      secretKey: SecretKey(ks.key),
      nonce: ks.baseNonce,
      aad: aad ?? Uint8List(0),
    );

    final out = Uint8List(encSize + secretBox.cipherText.length + tagSize);
    out.setRange(0, encSize, enc);
    out.setRange(encSize, encSize + secretBox.cipherText.length, secretBox.cipherText);
    out.setRange(encSize + secretBox.cipherText.length, out.length, secretBox.mac.bytes);
    return out;
  }

  static Future<Uint8List> openBase({
    required Uint8List recipientPrivateKey,
    required Uint8List recipientPublicKey,
    required Uint8List sealedEnvelope,
    Uint8List? info,
    Uint8List? aad,
  }) async {
    if (recipientPrivateKey.length != 32 || recipientPublicKey.length != 32) {
      throw ArgumentError('X25519 keys must be 32 bytes.');
    }
    if (sealedEnvelope.length < encSize + tagSize) {
      throw StateError('HPKE envelope shorter than minimum enc + tag length.');
    }

    final enc = sealedEnvelope.sublist(0, encSize);
    final cipherLen = sealedEnvelope.length - encSize - tagSize;
    final ciphertext = sealedEnvelope.sublist(encSize, encSize + cipherLen);
    final tag = sealedEnvelope.sublist(encSize + cipherLen);

    final recipientKeyPair = SimpleKeyPairData(
      recipientPrivateKey,
      publicKey: SimplePublicKey(recipientPublicKey, type: KeyPairType.x25519),
      type: KeyPairType.x25519,
    );

    final dhSecret = await _x25519.sharedSecretKey(
      keyPair: recipientKeyPair,
      remotePublicKey: SimplePublicKey(enc, type: KeyPairType.x25519),
    );
    final dh = Uint8List.fromList(await dhSecret.extractBytes());

    final kemContext = Uint8List(64)
      ..setRange(0, 32, enc)
      ..setRange(32, 64, recipientPublicKey);

    final eaePrk = await _labeledExtract(Uint8List(0), _kemSuiteId, _eaePrkLabel, dh);
    final sharedSecret = await _labeledExpand(eaePrk, _kemSuiteId, _sharedSecretLabel, kemContext, 32);

    final ks = await _keyScheduleBase(sharedSecret, info ?? Uint8List(0));
    final plain = await _aead.decrypt(
      SecretBox(ciphertext, nonce: ks.baseNonce, mac: Mac(tag)),
      secretKey: SecretKey(ks.key),
      aad: aad ?? Uint8List(0),
    );
    return Uint8List.fromList(plain);
  }

  /// Exposed for RFC 9180 Appendix A.2 vector testing.
  static Future<Uint8List> deriveKemSharedSecret({
    required Uint8List senderEphemeralPrivateKey,
    required Uint8List senderEphemeralPublicKey,
    required Uint8List recipientPublicKey,
  }) async {
    final senderKeyPair = SimpleKeyPairData(
      senderEphemeralPrivateKey,
      publicKey: SimplePublicKey(senderEphemeralPublicKey, type: KeyPairType.x25519),
      type: KeyPairType.x25519,
    );
    return _deriveKemSharedSecretWithKeyPair(
      senderKeyPair: senderKeyPair,
      enc: senderEphemeralPublicKey,
      recipientPublicKey: recipientPublicKey,
    );
  }

  static Future<Uint8List> _deriveKemSharedSecretWithKeyPair({
    required KeyPair senderKeyPair,
    required Uint8List enc,
    required Uint8List recipientPublicKey,
  }) async {
    final dhSecret = await _x25519.sharedSecretKey(
      keyPair: senderKeyPair,
      remotePublicKey: SimplePublicKey(recipientPublicKey, type: KeyPairType.x25519),
    );
    final dh = Uint8List.fromList(await dhSecret.extractBytes());

    final kemContext = Uint8List(64)
      ..setRange(0, 32, enc)
      ..setRange(32, 64, recipientPublicKey);

    final eaePrk = await _labeledExtract(Uint8List(0), _kemSuiteId, _eaePrkLabel, dh);
    return _labeledExpand(eaePrk, _kemSuiteId, _sharedSecretLabel, kemContext, 32);
  }

  static Future<({Uint8List key, Uint8List baseNonce})> _keyScheduleBase(
    Uint8List sharedSecret,
    Uint8List info,
  ) async {
    final pskIdHash = await _labeledExtract(Uint8List(0), _hpkeSuiteId, _pskIdHashLabel, Uint8List(0));
    final infoHash = await _labeledExtract(Uint8List(0), _hpkeSuiteId, _infoHashLabel, info);

    final ksContext = Uint8List(1 + 32 + 32);
    ksContext[0] = 0x00;
    ksContext.setRange(1, 33, pskIdHash);
    ksContext.setRange(33, 65, infoHash);

    final secret = await _labeledExtract(sharedSecret, _hpkeSuiteId, _secretLabel, Uint8List(0));
    final key = await _labeledExpand(secret, _hpkeSuiteId, _keyLabel, ksContext, 32);
    final baseNonce = await _labeledExpand(secret, _hpkeSuiteId, _baseNonceLabel, ksContext, 12);
    return (key: key, baseNonce: baseNonce);
  }

  static Future<Uint8List> _labeledExtract(
    Uint8List salt,
    Uint8List suiteId,
    Uint8List label,
    Uint8List ikm,
  ) async {
    final labeledIkm = Uint8List(_versionPrefix.length + suiteId.length + label.length + ikm.length);
    var pos = 0;
    labeledIkm.setRange(pos, pos + _versionPrefix.length, _versionPrefix);
    pos += _versionPrefix.length;
    labeledIkm.setRange(pos, pos + suiteId.length, suiteId);
    pos += suiteId.length;
    labeledIkm.setRange(pos, pos + label.length, label);
    pos += label.length;
    labeledIkm.setRange(pos, pos + ikm.length, ikm);

    final effectiveSalt = salt.isEmpty ? Uint8List(32) : salt;
    final mac = await _hmacSha256.calculateMac(labeledIkm, secretKey: SecretKey(effectiveSalt));
    return Uint8List.fromList(mac.bytes);
  }

  static Future<Uint8List> _labeledExpand(
    Uint8List prk,
    Uint8List suiteId,
    Uint8List label,
    Uint8List info,
    int length,
  ) async {
    final labeledInfo = Uint8List(2 + _versionPrefix.length + suiteId.length + label.length + info.length);
    ByteData.sublistView(labeledInfo).setUint16(0, length, Endian.big);
    var pos = 2;
    labeledInfo.setRange(pos, pos + _versionPrefix.length, _versionPrefix);
    pos += _versionPrefix.length;
    labeledInfo.setRange(pos, pos + suiteId.length, suiteId);
    pos += suiteId.length;
    labeledInfo.setRange(pos, pos + label.length, label);
    pos += label.length;
    labeledInfo.setRange(pos, pos + info.length, info);

    return _hkdfExpand(prk, labeledInfo, length);
  }

  static Future<Uint8List> _hkdfExpand(Uint8List prk, Uint8List info, int length) async {
    final out = Uint8List(length);
    var tPrev = Uint8List(0);
    var offset = 0;
    var counter = 1;
    final prkKey = SecretKey(prk);

    while (offset < length) {
      final input = Uint8List(tPrev.length + info.length + 1);
      input.setRange(0, tPrev.length, tPrev);
      input.setRange(tPrev.length, tPrev.length + info.length, info);
      input[input.length - 1] = counter++;

      final mac = await _hmacSha256.calculateMac(input, secretKey: prkKey);
      tPrev = Uint8List.fromList(mac.bytes);

      final take = (length - offset) < tPrev.length ? (length - offset) : tPrev.length;
      out.setRange(offset, offset + take, tPrev);
      offset += take;
    }

    return out;
  }
}
