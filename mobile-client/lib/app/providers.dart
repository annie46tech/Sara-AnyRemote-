import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/config/connectivity_config.dart';
import '../core/crypto/device_identity.dart';
import '../core/network/mdns_discovery.dart';
import '../core/storage/trust_store.dart';
import '../core/webrtc/remote_session_controller.dart';
import '../core/webrtc/remote_session_state.dart';

final trustStoreProvider = Provider<TrustStore>((ref) => TrustStore());

final deviceIdentityProvider = FutureProvider<DeviceIdentity>((ref) {
  return ref.read(trustStoreProvider).loadOrCreateIdentity();
});

class TrustedHostsNotifier extends AsyncNotifier<List<TrustedHost>> {
  @override
  Future<List<TrustedHost>> build() {
    return ref.read(trustStoreProvider).loadTrustedHosts();
  }

  Future<void> upsert(TrustedHost host) async {
    final updated = await ref.read(trustStoreProvider).upsertHost(host);
    state = AsyncData(updated);
  }

  Future<void> remove(String hostId) async {
    final updated = await ref.read(trustStoreProvider).removeHost(hostId);
    state = AsyncData(updated);
  }
}

final trustedHostsProvider = AsyncNotifierProvider<TrustedHostsNotifier, List<TrustedHost>>(
  TrustedHostsNotifier.new,
);

class ThemeModeNotifier extends Notifier<ThemeMode> {
  @override
  ThemeMode build() {
    _loadSaved();
    return ThemeMode.dark;
  }

  Future<void> _loadSaved() async {
    final saved = await ref.read(trustStoreProvider).loadThemeMode();
    state = saved;
  }

  Future<void> toggle() async {
    final next = state == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark;
    state = next;
    await ref.read(trustStoreProvider).saveThemeMode(next);
  }
}

final themeModeProvider = NotifierProvider<ThemeModeNotifier, ThemeMode>(
  ThemeModeNotifier.new,
);

final mdnsServiceProvider = Provider<MdnsDiscoveryService>((ref) {
  final svc = MdnsDiscoveryService();
  svc.start();
  ref.onDispose(() {
    svc.dispose();
  });
  return svc;
});

final discoveredPcsProvider = StreamProvider<List<DiscoveredPc>>((ref) async* {
  final svc = ref.watch(mdnsServiceProvider);
  yield svc.current;
  yield* svc.stream;
});

class CloudSettingsNotifier extends Notifier<CloudEndpointSettings> {
  static const _envDefault = String.fromEnvironment('SARA_ENV', defaultValue: 'lanOnly');
  static const _wssDefault = String.fromEnvironment('SARA_SIGNALING_WSS_URL', defaultValue: '');
  static const _stunDefault = String.fromEnvironment('SARA_STUN_URL', defaultValue: 'stun:stun.l.google.com:19302');

  @override
  CloudEndpointSettings build() {
    _loadSaved();
    final initialEnv = ConnectivityEnvironment.values.firstWhere(
      (e) => e.name == _envDefault,
      orElse: () => ConnectivityEnvironment.lanOnly,
    );
    return CloudEndpointSettings(
      environment: initialEnv,
      signalingUrl: _wssDefault,
      stunUrl: _stunDefault,
    );
  }

  Future<void> _loadSaved() async {
    final saved = await ref.read(trustStoreProvider).loadCloudSettings();
    if (saved.isCloudConfigured || _wssDefault.isEmpty) {
      state = saved;
    }
  }

  Future<void> update(CloudEndpointSettings next) async {
    state = next;
    await ref.read(trustStoreProvider).saveCloudSettings(next);
  }
}

final cloudSettingsProvider = NotifierProvider<CloudSettingsNotifier, CloudEndpointSettings>(
  CloudSettingsNotifier.new,
);

final connectivityProfileProvider = Provider<ConnectivityProfile>((ref) {
  final cfg = ref.watch(cloudSettingsProvider);
  final stunList = cfg.stunUrl.trim().isNotEmpty
      ? <String>[cfg.stunUrl.trim(), 'stun:stun.cloudflare.com:3478']
      : const <String>['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'];
  final wssUrl = cfg.signalingUrl.trim();

  switch (cfg.environment) {
    case ConnectivityEnvironment.localDev:
      return ConnectivityProfile.localDev(
        wsUrl: wssUrl.isNotEmpty ? wssUrl : 'ws://127.0.0.1:8787/ws',
        stunUrls: stunList,
      );
    case ConnectivityEnvironment.cloudStaging:
      if (wssUrl.isNotEmpty) {
        try {
          return ConnectivityProfile.cloudStaging(wssUrl: wssUrl, stunUrls: stunList);
        } catch (_) {}
      }
      return ConnectivityProfile.lanOnly();
    case ConnectivityEnvironment.production:
      if (wssUrl.isNotEmpty) {
        try {
          return ConnectivityProfile.production(wssUrl: wssUrl, stunUrls: stunList);
        } catch (_) {}
      }
      return ConnectivityProfile.lanOnly();
    case ConnectivityEnvironment.lanOnly:
      return ConnectivityProfile.lanOnly();
  }
});

final remoteSessionProvider = NotifierProvider<RemoteSessionController, RemoteSessionState>(
  RemoteSessionController.new,
);
