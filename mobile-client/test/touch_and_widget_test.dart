import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:anyremote_mobile/app/providers.dart';
import 'package:anyremote_mobile/core/crypto/device_identity.dart';
import 'package:anyremote_mobile/core/network/mdns_discovery.dart';
import 'package:anyremote_mobile/core/protocol/wire_messages.dart';
import 'package:anyremote_mobile/core/protocol/windows_key_map.dart';
import 'package:anyremote_mobile/core/storage/trust_store.dart';
import 'package:anyremote_mobile/features/home/home_screen.dart';
import 'package:anyremote_mobile/features/remote_control/touch_coordinate_mapper.dart';

void main() {
  test('TouchCoordinateMapper handles BoxFit.contain letterboxing and pinch zoom inverse transform', () {
    // 1920x1080 stream inside a 1000x1000 square viewport:
    // contained video rect has width=1000, height=562.5, top=(1000-562.5)/2=218.75
    const viewport = Size(1000, 1000);
    final rect = TouchCoordinateMapper.computeContainedVideoRect(
      viewportSize: viewport,
      videoWidth: 1920,
      videoHeight: 1080,
    );
    expect(rect.left, closeTo(0, 0.01));
    expect(rect.width, closeTo(1000, 0.01));
    expect(rect.top, closeTo(218.75, 0.01));
    expect(rect.height, closeTo(562.5, 0.01));

    // Exact center of viewport -> (32768, 32768)
    final center = TouchCoordinateMapper.mapViewportPointToNormalized(
      localPosition: const Offset(500, 500),
      viewportSize: viewport,
      videoWidth: 1920,
      videoHeight: 1080,
    );
    expect(center.x, closeTo(32768, 2));
    expect(center.y, closeTo(32768, 2));

    // Zoomed 2x anchored at (-500, -500): viewport (500, 500) maps back to content (500, 500) -> center!
    final zoomedCenter = TouchCoordinateMapper.mapViewportPointToNormalized(
      localPosition: const Offset(500, 500),
      viewportSize: viewport,
      videoWidth: 1920,
      videoHeight: 1080,
      scale: 2.0,
      panOffset: const Offset(-500, -500),
    );
    expect(zoomedCenter.x, closeTo(32768, 2));
    expect(zoomedCenter.y, closeTo(32768, 2));
  });

  test('WindowsKeyMap resolves hardware/shortcut keys accurately', () {
    final cSpec = WindowsKeyMap.resolveAsciiChar('c');
    expect(cSpec, isNotNull);
    expect(cSpec!.virtualKey, 67);
    expect(cSpec.scanCode, 46);

    final escSpec = WindowsKeyMap.resolveLogicalKey(LogicalKeyboardKey.escape);
    expect(escSpec, isNotNull);
    expect(escSpec!.virtualKey, 0x1B);
    expect(escSpec.scanCode, 0x01);

    final msg = WindowsKeyMap.toKeyMessage(cSpec, isDown: true, modifiers: ModifierMask.ctrl);
    expect(msg.virtualKey, 67);
    expect(msg.scanCode, 46);
    expect(msg.modifiers, ModifierMask.ctrl);
  });

  testWidgets('HomeScreen renders paired PC cards and theme/pair actions cleanly', (tester) async {
    final mob = await DeviceIdentity.generate(prefix: 'MOB');
    final host = TrustedHost(
      hostId: 'PC-ABCD-1234',
      hostName: 'GamingRig',
      ed25519PubB64Url: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      x25519PubB64Url: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      lastWsUrl: 'ws://192.168.1.50:47832/ws',
      lastIpAddress: '192.168.1.50',
      pairedAtUtc: DateTime.now().toUtc(),
      lastSeenUtc: DateTime.now().toUtc(),
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          deviceIdentityProvider.overrideWith((ref) async => mob),
          trustedHostsProvider.overrideWith(() => _FakeTrustedHosts([host])),
          discoveredPcsProvider.overrideWith((ref) => const Stream<List<DiscoveredPc>>.empty()),
        ],
        child: const MaterialApp(home: HomeScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('AnyRemote'), findsOneWidget);
    expect(find.text('GamingRig'), findsOneWidget);
    expect(find.text('Connect'), findsOneWidget);
    expect(find.text('Pair PC'), findsOneWidget);
  });
}

class _FakeTrustedHosts extends TrustedHostsNotifier {
  final List<TrustedHost> initial;
  _FakeTrustedHosts(this.initial);

  @override
  Future<List<TrustedHost>> build() async => initial;
}
