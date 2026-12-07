import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:go_router/go_router.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../core/network/mdns_discovery.dart';
import '../../core/storage/trust_store.dart';
import '../../core/webrtc/remote_session_state.dart';

class ConnectionScreen extends ConsumerStatefulWidget {
  final String hostId;
  final TrustedHost? initialHost;

  const ConnectionScreen({super.key, required this.hostId, this.initialHost});

  @override
  ConsumerState<ConnectionScreen> createState() => _ConnectionScreenState();
}

class _ConnectionScreenState extends ConsumerState<ConnectionScreen> {
  int _selectedPreset = 0; // 0=Auto 1080p60, 1=1080p60, 2=720p60, 3=1080p30

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _startConnection());
  }

  Future<void> _startConnection() async {
    final identity = await ref.read(deviceIdentityProvider.future);
    final hosts = ref.read(trustedHostsProvider).value ?? await ref.read(trustStoreProvider).loadTrustedHosts();
    final host = widget.initialHost ??
        hosts.cast<TrustedHost?>().firstWhere(
              (h) => h?.hostId.toUpperCase() == widget.hostId.toUpperCase(),
              orElse: () => null,
            );
    if (host == null) return;

    final disc = (ref.read(discoveredPcsProvider).value ?? const <DiscoveredPc>[])
        .cast<DiscoveredPc?>()
        .firstWhere((p) => p?.hostId.toUpperCase() == host.hostId.toUpperCase(), orElse: () => null);

    final connectivity = ref.read(connectivityProfileProvider);
    await ref.read(remoteSessionProvider.notifier).connect(
          identity: identity,
          host: host,
          overrideWsUrl: disc?.wsUrl,
          connectivity: connectivity,
        );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final session = ref.watch(remoteSessionProvider);
    final ctrl = ref.read(remoteSessionProvider.notifier);

    return Scaffold(
      appBar: AppBar(
        title: Text(session.host?.hostName ?? widget.initialHost?.hostName ?? widget.hostId),
        actions: [
          if (session.isConnected || session.isConnecting)
            TextButton.icon(
              onPressed: () async {
                await ctrl.disconnect();
                if (context.mounted) context.go('/');
              },
              icon: const Icon(Icons.power_settings_new_rounded, color: AppColors.danger),
              label: const Text('Disconnect', style: TextStyle(color: AppColors.danger)),
            ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          // Live H.264 Desktop Stream Preview
          AspectRatio(
            aspectRatio: 16 / 9,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(18),
              child: Container(
                color: Colors.black,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    if (session.hasVideoTrack)
                      RTCVideoView(
                        ctrl.renderer,
                        objectFit: RTCVideoViewObjectFit.RTCVideoViewObjectFitContain,
                      )
                    else
                      Center(
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (session.isConnecting)
                              const CircularProgressIndicator()
                            else
                              Icon(
                                session.phase == SessionPhase.error
                                    ? Icons.error_outline_rounded
                                    : Icons.desktop_windows_rounded,
                                size: 42,
                                color: session.phase == SessionPhase.error ? AppColors.danger : Colors.white54,
                              ),
                            const SizedBox(height: 12),
                            Padding(
                              padding: const EdgeInsets.symmetric(horizontal: 20),
                              child: Text(
                                session.statusText,
                                textAlign: TextAlign.center,
                                style: const TextStyle(color: Colors.white70, fontSize: 13),
                              ),
                            ),
                          ],
                        ),
                      ),
                    if (session.isConnected)
                      Positioned(
                        top: 10,
                        left: 10,
                        child: _QualityBadge(session: session),
                      ),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(height: 16),

          if (session.errorMessage != null) ...[
            Card(
              color: AppColors.danger.withValues(alpha: 0.14),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(14),
                side: const BorderSide(color: AppColors.danger),
              ),
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(session.errorMessage!, style: const TextStyle(fontWeight: FontWeight.w600)),
                    const SizedBox(height: 10),
                    FilledButton.icon(
                      onPressed: _startConnection,
                      icon: const Icon(Icons.refresh_rounded),
                      label: const Text('Retry Connection'),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 16),
          ],

          // Telemetry & Quality Card
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Text('Performance & Security', style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
                      const Spacer(),
                      if (session.dtlsVerified)
                        const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(Icons.lock_rounded, size: 15, color: AppColors.success),
                            SizedBox(width: 4),
                            Text('Encrypted Link', style: TextStyle(fontSize: 12, color: AppColors.success, fontWeight: FontWeight.w600)),
                          ],
                        ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      _StatMetric(label: 'Resolution', value: '${session.width}×${session.height}'),
                      _StatMetric(label: 'FPS', value: '${session.effectiveFps}'),
                      _StatMetric(label: 'Bitrate', value: '${(session.bitrateKbps / 1000.0).toStringAsFixed(1)} Mbps'),
                      _StatMetric(label: 'RTT', value: '${session.rttMs} ms'),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(
                    'Codec: ${session.codecName} (${session.isHardwareEncoder ? "HW Encoded" : "MediaFoundation"})  •  Loss: ${session.lossPercent.toStringAsFixed(1)}%  •  Path: ${session.pathLabel}',
                    style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),

          // Quality Preset Selector
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Performance Mode', style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      _presetChip(ctrl, 0, 'Auto Smooth', 1080, 60, true),
                      _presetChip(ctrl, 1, 'HD 60 FPS', 1080, 60, false),
                      _presetChip(ctrl, 2, 'Data Saver (720p)', 720, 60, false),
                      _presetChip(ctrl, 3, 'Battery Saver (30 FPS)', 1080, 30, false),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 20),

          FilledButton.icon(
            onPressed: session.isConnected ? () => context.push('/remote/${widget.hostId}') : null,
            icon: const Icon(Icons.fullscreen_rounded),
            label: const Text('Enter Fullscreen Desktop'),
          ),
        ],
      ),
    );
  }

  Widget _presetChip(
    dynamic ctrl,
    int index,
    String label,
    int maxHeight,
    int fps,
    bool auto,
  ) {
    return ChoiceChip(
      label: Text(label),
      selected: _selectedPreset == index,
      onSelected: (_) {
        setState(() => _selectedPreset = index);
        ctrl.sendQualityRequest(maxHeight: maxHeight, fps: fps, auto: auto);
      },
    );
  }
}

class _QualityBadge extends StatelessWidget {
  final RemoteSessionState session;
  const _QualityBadge({required this.session});

  @override
  Widget build(BuildContext context) {
    final (color, label) = switch (session.quality) {
      ConnectionQuality.excellent => (AppColors.success, 'Excellent'),
      ConnectionQuality.good => (AppColors.success, 'Good'),
      ConnectionQuality.fair => (AppColors.warning, 'Fair'),
      ConnectionQuality.poor => (AppColors.danger, 'Poor'),
      ConnectionQuality.offline => (Colors.grey, 'Offline'),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: Colors.black.withValues(alpha: 0.65),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.signal_cellular_alt_rounded, size: 14, color: color),
          const SizedBox(width: 5),
          Text(
            '$label • ${session.effectiveFps} FPS • ${session.rttMs} ms',
            style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w600),
          ),
        ],
      ),
    );
  }
}

class _StatMetric extends StatelessWidget {
  final String label;
  final String value;
  const _StatMetric({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
        const SizedBox(height: 2),
        Text(value, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
      ],
    );
  }
}
