import 'dart:convert';
import 'dart:typed_data';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../config/connectivity_config.dart';
import '../crypto/base_codecs.dart';
import '../crypto/device_identity.dart';

class CloudEndpointSettings {
  final ConnectivityEnvironment environment;
  final String signalingUrl;
  final String stunUrl;

  const CloudEndpointSettings({
    this.environment = ConnectivityEnvironment.lanOnly,
    this.signalingUrl = '',
    this.stunUrl = 'stun:stun.l.google.com:19302',
  });

  bool get isCloudConfigured =>
      environment != ConnectivityEnvironment.lanOnly && signalingUrl.trim().isNotEmpty;

  Map<String, dynamic> toJson() => {
        'environment': environment.name,
        'signalingUrl': signalingUrl,
        'stunUrl': stunUrl,
      };

  factory CloudEndpointSettings.fromJson(Map<String, dynamic> json) {
    final envStr = json['environment'] as String? ?? 'lanOnly';
    final env = ConnectivityEnvironment.values.firstWhere(
      (e) => e.name == envStr,
      orElse: () => ConnectivityEnvironment.lanOnly,
    );
    return CloudEndpointSettings(
      environment: env,
      signalingUrl: json['signalingUrl'] as String? ?? '',
      stunUrl: json['stunUrl'] as String? ?? 'stun:stun.l.google.com:19302',
    );
  }
}

class TrustedHost {
  final String hostId;
  final String hostName;
  final String ed25519PubB64Url;
  final String x25519PubB64Url;
  final String lastWsUrl;
  final String? lastIpAddress;
  final int wsPort;
  final DateTime pairedAtUtc;
  final DateTime lastSeenUtc;
  final bool allowClipboard;

  const TrustedHost({
    required this.hostId,
    required this.hostName,
    required this.ed25519PubB64Url,
    required this.x25519PubB64Url,
    required this.lastWsUrl,
    this.lastIpAddress,
    this.wsPort = 47832,
    required this.pairedAtUtc,
    required this.lastSeenUtc,
    this.allowClipboard = false,
  });

  Uint8List get ed25519PublicKey => fromBase64Url(ed25519PubB64Url);
  Uint8List get x25519PublicKey => fromBase64Url(x25519PubB64Url);

  TrustedHost copyWith({
    String? hostName,
    String? lastWsUrl,
    String? lastIpAddress,
    int? wsPort,
    DateTime? lastSeenUtc,
    bool? allowClipboard,
  }) {
    return TrustedHost(
      hostId: hostId,
      hostName: hostName ?? this.hostName,
      ed25519PubB64Url: ed25519PubB64Url,
      x25519PubB64Url: x25519PubB64Url,
      lastWsUrl: lastWsUrl ?? this.lastWsUrl,
      lastIpAddress: lastIpAddress ?? this.lastIpAddress,
      wsPort: wsPort ?? this.wsPort,
      pairedAtUtc: pairedAtUtc,
      lastSeenUtc: lastSeenUtc ?? this.lastSeenUtc,
      allowClipboard: allowClipboard ?? this.allowClipboard,
    );
  }

  Map<String, dynamic> toJson() => {
        'hostId': hostId,
        'hostName': hostName,
        'ed25519PubB64Url': ed25519PubB64Url,
        'x25519PubB64Url': x25519PubB64Url,
        'lastWsUrl': lastWsUrl,
        'lastIpAddress': lastIpAddress,
        'wsPort': wsPort,
        'pairedAtUtc': pairedAtUtc.toIso8601String(),
        'lastSeenUtc': lastSeenUtc.toIso8601String(),
        'allowClipboard': allowClipboard,
      };

  factory TrustedHost.fromJson(Map<String, dynamic> json) {
    return TrustedHost(
      hostId: json['hostId'] as String,
      hostName: json['hostName'] as String? ?? 'Windows PC',
      ed25519PubB64Url: json['ed25519PubB64Url'] as String,
      x25519PubB64Url: json['x25519PubB64Url'] as String,
      lastWsUrl: json['lastWsUrl'] as String? ?? '',
      lastIpAddress: json['lastIpAddress'] as String?,
      wsPort: (json['wsPort'] as num?)?.toInt() ?? 47832,
      pairedAtUtc: DateTime.tryParse(json['pairedAtUtc'] as String? ?? '') ?? DateTime.now().toUtc(),
      lastSeenUtc: DateTime.tryParse(json['lastSeenUtc'] as String? ?? '') ?? DateTime.now().toUtc(),
      allowClipboard: json['allowClipboard'] as bool? ?? false,
    );
  }
}

class TrustStore {
  static const _identityKey = 'anyremote.client.identity.v1';
  static const _hostsKey = 'anyremote.trusted.hosts.v1';
  static const _themeKey = 'anyremote.ui.theme.v1';
  static const _cloudKey = 'anyremote.cloud.settings.v1';

  final FlutterSecureStorage _storage;

  TrustStore({FlutterSecureStorage? storage})
      : _storage = storage ?? const FlutterSecureStorage();

  Future<DeviceIdentity> loadOrCreateIdentity() async {
    final raw = await _storage.read(key: _identityKey);
    if (raw != null && raw.isNotEmpty) {
      try {
        final decoded = jsonDecode(raw) as Map<String, dynamic>;
        return await DeviceIdentity.fromJsonMap(decoded);
      } catch (_) {
        // Regenerate if storage entry corrupted
      }
    }

    final created = await DeviceIdentity.generate(prefix: 'MOB');
    await _storage.write(key: _identityKey, value: jsonEncode(created.toJsonMap()));
    return created;
  }

  Future<List<TrustedHost>> loadTrustedHosts() async {
    final raw = await _storage.read(key: _hostsKey);
    if (raw == null || raw.isEmpty) return const [];
    try {
      final list = jsonDecode(raw) as List<dynamic>;
      return list.map((e) => TrustedHost.fromJson(e as Map<String, dynamic>)).toList();
    } catch (_) {
      return const [];
    }
  }

  Future<void> saveTrustedHosts(List<TrustedHost> hosts) async {
    await _storage.write(
      key: _hostsKey,
      value: jsonEncode(hosts.map((e) => e.toJson()).toList()),
    );
  }

  Future<List<TrustedHost>> upsertHost(TrustedHost host) async {
    final list = [...await loadTrustedHosts()];
    final idx = list.indexWhere((h) => h.hostId.toUpperCase() == host.hostId.toUpperCase());
    if (idx >= 0) {
      list[idx] = host;
    } else {
      list.insert(0, host);
    }
    await saveTrustedHosts(list);
    return list;
  }

  Future<List<TrustedHost>> removeHost(String hostId) async {
    final list = (await loadTrustedHosts())
        .where((h) => h.hostId.toUpperCase() != hostId.toUpperCase())
        .toList();
    await saveTrustedHosts(list);
    return list;
  }

  Future<ThemeMode> loadThemeMode() async {
    final raw = await _storage.read(key: _themeKey);
    return switch (raw) {
      'light' => ThemeMode.light,
      'system' => ThemeMode.system,
      _ => ThemeMode.dark,
    };
  }

  Future<void> saveThemeMode(ThemeMode mode) async {
    final val = switch (mode) {
      ThemeMode.light => 'light',
      ThemeMode.system => 'system',
      ThemeMode.dark => 'dark',
    };
    await _storage.write(key: _themeKey, value: val);
  }

  Future<CloudEndpointSettings> loadCloudSettings() async {
    try {
      final raw = await _storage.read(key: _cloudKey);
      if (raw == null || raw.isEmpty) return const CloudEndpointSettings();
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      return CloudEndpointSettings.fromJson(decoded);
    } catch (_) {
      return const CloudEndpointSettings();
    }
  }

  Future<void> saveCloudSettings(CloudEndpointSettings settings) async {
    await _storage.write(key: _cloudKey, value: jsonEncode(settings.toJson()));
  }
}
