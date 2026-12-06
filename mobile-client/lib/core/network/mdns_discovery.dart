import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:flutter/services.dart';

class DiscoveredPc {
  final String hostId;
  final String hostName;
  final String ipAddress;
  final int wsPort;
  final DateTime lastSeenAt;

  const DiscoveredPc({
    required this.hostId,
    required this.hostName,
    required this.ipAddress,
    required this.wsPort,
    required this.lastSeenAt,
  });

  String get wsUrl => 'ws://$ipAddress:${wsPort > 0 ? wsPort : 47832}/ws';
}

/// Pure-Dart RFC 6762 mDNS multicast browser for `_anyremote._tcp.local`
/// matching host-windows MdnsAdvertiser.cs announcements cleanly on Wi-Fi LAN.
class MdnsDiscoveryService {
  static const String serviceType = '_anyremote._tcp.local';
  static const String _multicastIp = '224.0.0.251';
  static const int _mdnsPort = 5353;
  static const MethodChannel _multicastChannel = MethodChannel('com.anyremote.anyremote_mobile/multicast');

  final Map<String, DiscoveredPc> _discovered = {};
  final StreamController<List<DiscoveredPc>> _controller = StreamController<List<DiscoveredPc>>.broadcast();

  RawDatagramSocket? _socket;
  Timer? _queryTimer;
  bool _running = false;

  Stream<List<DiscoveredPc>> get stream => _controller.stream;
  List<DiscoveredPc> get current => _discovered.values.toList()
    ..sort((a, b) => b.lastSeenAt.compareTo(a.lastSeenAt));

  Future<void> start() async {
    if (_running) return;
    _running = true;

    try {
      await _multicastChannel.invokeMethod<bool>('acquire');
    } catch (_) {
      // Non-Android / unit tests skip native MulticastLock
    }

    try {
      _socket = await RawDatagramSocket.bind(
        InternetAddress.anyIPv4,
        _mdnsPort,
        reuseAddress: true,
        reusePort: Platform.isIOS || Platform.isMacOS,
      );
    } catch (_) {
      // Fallback to ephemeral port if 5353 cannot bind exclusively
      try {
        _socket = await RawDatagramSocket.bind(InternetAddress.anyIPv4, 0, reuseAddress: true);
      } catch (_) {
        return;
      }
    }

    try {
      _socket?.joinMulticast(InternetAddress(_multicastIp));
    } catch (_) {}

    _socket?.listen((event) {
      if (event == RawSocketEvent.read) {
        final d = _socket?.receive();
        if (d != null) {
          final parsed = parseMdnsPacket(d.data, sourceIp: d.address.address);
          if (parsed != null) {
            _discovered[parsed.hostId.toUpperCase()] = parsed;
            _controller.add(current);
          }
        }
      }
    });

    await sendProbeQuery();
    _queryTimer = Timer.periodic(const Duration(seconds: 4), (_) {
      _pruneStale();
      sendProbeQuery();
    });
  }

  Future<void> sendProbeQuery() async {
    final sock = _socket;
    if (sock == null) return;
    try {
      final pkt = buildPtrQueryPacket(serviceType);
      sock.send(pkt, InternetAddress(_multicastIp), _mdnsPort);
    } catch (_) {}
  }

  void _pruneStale() {
    final cutoff = DateTime.now().subtract(const Duration(minutes: 2));
    var changed = false;
    _discovered.removeWhere((_, v) {
      final expired = v.lastSeenAt.isBefore(cutoff);
      if (expired) changed = true;
      return expired;
    });
    if (changed) _controller.add(current);
  }

  Future<void> stop() async {
    _running = false;
    _queryTimer?.cancel();
    _queryTimer = null;
    _socket?.close();
    _socket = null;
    try {
      await _multicastChannel.invokeMethod<bool>('release');
    } catch (_) {}
  }

  Future<void> dispose() async {
    await stop();
    await _controller.close();
  }

  static Uint8List buildPtrQueryPacket(String service) {
    final out = BytesBuilder();
    // DNS Header: ID=0, Flags=0, QD=1, AN=0, NS=0, AR=0
    out.add([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]);
    for (final label in service.split('.').where((s) => s.isNotEmpty)) {
      final bytes = utf8.encode(label);
      final len = bytes.length > 63 ? 63 : bytes.length;
      out.addByte(len);
      out.add(bytes.sublist(0, len));
    }
    out.addByte(0);
    // QTYPE = PTR (12), QCLASS = IN (1)
    out.add([0, 12, 0, 1]);
    return out.toBytes();
  }

  static DiscoveredPc? parseMdnsPacket(Uint8List packet, {String? sourceIp}) {
    if (packet.length < 12) return null;
    final bd = ByteData.sublistView(packet);
    final flags = bd.getUint16(2, Endian.big);
    if ((flags & 0x8000) == 0) return null; // ignore queries

    final qdCount = bd.getUint16(4, Endian.big);
    final anCount = bd.getUint16(6, Endian.big);
    final nsCount = bd.getUint16(8, Endian.big);
    final arCount = bd.getUint16(10, Endian.big);

    var offset = 12;

    for (var i = 0; i < qdCount; i++) {
      final nameRes = _readDnsName(packet, offset);
      if (nameRes == null) return null;
      offset = nameRes.nextOffset + 4;
      if (offset > packet.length) return null;
    }

    var isAnyRemote = false;
    String? hostId;
    String? hostName;
    int? srvPort;
    int? txtWsPort;
    String? aRecordIp;

    final totalRr = anCount + nsCount + arCount;
    for (var i = 0; i < totalRr; i++) {
      final nameRes = _readDnsName(packet, offset);
      if (nameRes == null) break;
      offset = nameRes.nextOffset;
      if (offset + 10 > packet.length) break;

      final type = bd.getUint16(offset, Endian.big);
      final rdLen = bd.getUint16(offset + 8, Endian.big);
      offset += 10;
      if (offset + rdLen > packet.length) break;

      if (type == 12) {
        // PTR
        if (nameRes.name.toLowerCase().contains('_anyremote._tcp')) {
          isAnyRemote = true;
        }
        final target = _readDnsName(packet, offset);
        if (target != null && target.name.toLowerCase().contains('_anyremote._tcp')) {
          isAnyRemote = true;
        }
      } else if (type == 33 && rdLen >= 6) {
        // SRV
        if (nameRes.name.toLowerCase().contains('_anyremote._tcp')) {
          isAnyRemote = true;
          final port = bd.getUint16(offset + 4, Endian.big);
          if (port > 0) srvPort = port;
        }
      } else if (type == 16) {
        // TXT
        var tOff = offset;
        final tEnd = offset + rdLen;
        while (tOff < tEnd) {
          final strLen = packet[tOff++];
          if (tOff + strLen > tEnd) break;
          final entry = utf8.decode(packet.sublist(tOff, tOff + strLen), allowMalformed: true);
          tOff += strLen;
          if (entry.startsWith('id=')) {
            hostId = entry.substring(3);
          } else if (entry.startsWith('name=')) {
            hostName = entry.substring(5);
          } else if (entry.startsWith('ws=')) {
            txtWsPort = int.tryParse(entry.substring(3));
          }
        }
      } else if (type == 1 && rdLen == 4) {
        // A
        aRecordIp = '${packet[offset]}.${packet[offset + 1]}.${packet[offset + 2]}.${packet[offset + 3]}';
      }

      offset += rdLen;
    }

    if (!isAnyRemote || hostId == null || hostId.isEmpty) {
      return null;
    }

    final resolvedIp = aRecordIp ?? sourceIp;
    if (resolvedIp == null || resolvedIp.isEmpty) return null;

    return DiscoveredPc(
      hostId: hostId,
      hostName: (hostName != null && hostName.isNotEmpty) ? hostName : hostId,
      ipAddress: resolvedIp,
      wsPort: txtWsPort ?? srvPort ?? 47832,
      lastSeenAt: DateTime.now(),
    );
  }

  static ({String name, int nextOffset})? _readDnsName(Uint8List packet, int start) {
    final labels = <String>[];
    var offset = start;
    var jumped = false;
    var endOffset = start;
    var hops = 0;

    while (offset < packet.length && hops++ < 64) {
      final len = packet[offset];
      if (len == 0) {
        if (!jumped) endOffset = offset + 1;
        return (name: labels.join('.'), nextOffset: endOffset);
      }
      if ((len & 0xC0) == 0xC0) {
        if (offset + 1 >= packet.length) return null;
        final ptr = ((len & 0x3F) << 8) | packet[offset + 1];
        if (!jumped) endOffset = offset + 2;
        jumped = true;
        offset = ptr;
        continue;
      }
      offset++;
      if (offset + len > packet.length) return null;
      labels.add(utf8.decode(packet.sublist(offset, offset + len), allowMalformed: true));
      offset += len;
    }
    return null;
  }
}
