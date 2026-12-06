import 'package:go_router/go_router.dart';
import '../core/network/mdns_discovery.dart';
import '../core/storage/trust_store.dart';
import '../features/connection/connection_screen.dart';
import '../features/home/home_screen.dart';
import '../features/pairing/pair_screen.dart';
import '../features/remote_control/remote_control_screen.dart';

final appRouter = GoRouter(
  initialLocation: '/',
  routes: [
    GoRoute(
      path: '/',
      builder: (context, state) => const HomeScreen(),
    ),
    GoRoute(
      path: '/pair',
      builder: (context, state) {
        final prefilled = state.extra is DiscoveredPc ? state.extra as DiscoveredPc : null;
        return PairScreen(prefilledPc: prefilled);
      },
    ),
    GoRoute(
      path: '/connect/:hostId',
      builder: (context, state) {
        final hostId = state.pathParameters['hostId']!;
        final initialHost = state.extra is TrustedHost ? state.extra as TrustedHost : null;
        return ConnectionScreen(hostId: hostId, initialHost: initialHost);
      },
    ),
    GoRoute(
      path: '/remote/:hostId',
      builder: (context, state) {
        final hostId = state.pathParameters['hostId']!;
        return RemoteControlScreen(hostId: hostId);
      },
    ),
  ],
);
