import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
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

final remoteSessionProvider = NotifierProvider<RemoteSessionController, RemoteSessionState>(
  RemoteSessionController.new,
);
