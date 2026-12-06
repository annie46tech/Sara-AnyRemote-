import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:anyremote_mobile/app/providers.dart';
import 'package:anyremote_mobile/core/crypto/device_identity.dart';
import 'package:anyremote_mobile/core/network/mdns_discovery.dart';
import 'package:anyremote_mobile/core/storage/trust_store.dart';
import 'package:anyremote_mobile/main.dart';

void main() {
  testWidgets('AnyRemoteApp renders HomeScreen empty state and toggles dark/light theme', (tester) async {
    final mob = await DeviceIdentity.generate(prefix: 'MOB');

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          deviceIdentityProvider.overrideWith((ref) async => mob),
          trustedHostsProvider.overrideWith(() => _EmptyTrustedHosts()),
          discoveredPcsProvider.overrideWith((ref) => const Stream<List<DiscoveredPc>>.empty()),
          themeModeProvider.overrideWith(() => _MemoryThemeNotifier()),
        ],
        child: const AnyRemoteApp(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('AnyRemote'), findsOneWidget);
    expect(find.text('No PC Paired Yet'), findsOneWidget);
    expect(find.byIcon(Icons.light_mode_rounded), findsOneWidget);

    await tester.tap(find.byIcon(Icons.light_mode_rounded));
    await tester.pumpAndSettle();

    expect(find.byIcon(Icons.dark_mode_rounded), findsOneWidget);
  });
}

class _EmptyTrustedHosts extends TrustedHostsNotifier {
  @override
  Future<List<TrustedHost>> build() async => const [];
}

class _MemoryThemeNotifier extends ThemeModeNotifier {
  @override
  ThemeMode build() => ThemeMode.dark;

  @override
  Future<void> toggle() async {
    state = state == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark;
  }
}
