import 'dart:convert';
import 'dart:typed_data';

const String _crockfordAlphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

String toBase64Url(List<int> bytes) {
  return base64Url.encode(bytes).replaceAll('=', '');
}

Uint8List fromBase64Url(String input) {
  final normalized = base64Url.normalize(input.trim());
  return Uint8List.fromList(base64Url.decode(normalized));
}

String crockfordDeviceId(List<int> sha256OfPubKey, {String prefix = 'MOB'}) {
  if (sha256OfPubKey.length < 5) {
    throw ArgumentError('SHA-256 digest must be at least 5 bytes.');
  }
  var val = ((sha256OfPubKey[0] & 0xFF) << 32) |
      ((sha256OfPubKey[1] & 0xFF) << 24) |
      ((sha256OfPubKey[2] & 0xFF) << 16) |
      ((sha256OfPubKey[3] & 0xFF) << 8) |
      (sha256OfPubKey[4] & 0xFF);

  final chars = List<String>.filled(8, '0');
  for (var i = 7; i >= 0; i--) {
    chars[i] = _crockfordAlphabet[val & 0x1F];
    val = val >> 5;
  }
  final code = chars.join();
  return '$prefix-${code.substring(0, 4)}-${code.substring(4, 8)}';
}

Uint8List hexDecode(String hex) {
  final cleaned = hex.trim();
  if (cleaned.length.isOdd) {
    throw ArgumentError('Hex string must have even length.');
  }
  final out = Uint8List(cleaned.length ~/ 2);
  for (var i = 0; i < out.length; i++) {
    out[i] = int.parse(cleaned.substring(i * 2, i * 2 + 2), radix: 16);
  }
  return out;
}

String hexEncode(List<int> bytes) {
  final sb = StringBuffer();
  for (final b in bytes) {
    sb.write((b & 0xFF).toRadixString(16).padLeft(2, '0'));
  }
  return sb.toString();
}
