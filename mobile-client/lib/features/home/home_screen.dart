import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../core/config/connectivity_config.dart';
import '../../core/network/mdns_discovery.dart';
import '../../core/storage/trust_store.dart';

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final isDark = ref.watch(themeModeProvider) == ThemeMode.dark;
    final identityAsync = ref.watch(deviceIdentityProvider);
    final hostsAsync = ref.watch(trustedHostsProvider);
    final discoveredAsync = ref.watch(discoveredPcsProvider);
    final cloudCfg = ref.watch(cloudSettingsProvider);
    final session = ref.watch(remoteSessionProvider);

    final discoveredById = <String, DiscoveredPc>{};
    for (final pc in discoveredAsync.value ?? const <DiscoveredPc>[]) {
      discoveredById[pc.hostId.toUpperCase()] = pc;
    }

    final pairedHosts = hostsAsync.value ?? const <TrustedHost>[];
    final pairedIds = pairedHosts.map((h) => h.hostId.toUpperCase()).toSet();
    final unpairedDiscovered = (discoveredAsync.value ?? const <DiscoveredPc>[])
        .where((pc) => !pairedIds.contains(pc.hostId.toUpperCase()))
        .toList();

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 20,
        title: Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(10),
              child: Image.asset(
                'assets/sara_logo.png',
                width: 34,
                height: 34,
                fit: BoxFit.cover,
              ),
            ),
            const SizedBox(width: 12),
            const Text('AnyRemote', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 20)),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Cloud WAN Server Settings',
            icon: Icon(
              cloudCfg.isCloudConfigured ? Icons.cloud_done_rounded : Icons.cloud_queue_rounded,
              color: cloudCfg.isCloudConfigured ? AppColors.success : null,
            ),
            onPressed: () => _showCloudSettingsDialog(context, ref),
          ),
          IconButton(
            tooltip: 'Refresh Wi-Fi Discovery',
            icon: const Icon(Icons.radar_rounded),
            onPressed: () {
              ref.read(mdnsServiceProvider).sendProbeQuery();
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('Scanning local Wi-Fi for AnyRemote PCs...'),
                  duration: Duration(seconds: 2),
                ),
              );
            },
          ),
          IconButton(
            tooltip: isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme',
            icon: Icon(isDark ? Icons.light_mode_rounded : Icons.dark_mode_rounded),
            onPressed: () => ref.read(themeModeProvider.notifier).toggle(),
          ),
          const SizedBox(width: 8),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          await ref.read(mdnsServiceProvider).sendProbeQuery();
          ref.invalidate(trustedHostsProvider);
        },
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 100),
          children: [
            if (identityAsync.hasValue)
              _IdentityChipRow(deviceId: identityAsync.value!.deviceId),
            const SizedBox(height: 8),
            _CloudStatusChip(
              settings: cloudCfg,
              onTap: () => _showCloudSettingsDialog(context, ref),
            ),
            const SizedBox(height: 16),

            if (session.isConnected && session.host != null) ...[
              _ActiveSessionBanner(
                host: session.host!,
                fps: session.effectiveFps,
                width: session.width,
                height: session.height,
                onResume: () => context.push('/remote/${session.host!.hostId}'),
                onDisconnect: () => ref.read(remoteSessionProvider.notifier).disconnect(),
              ),
              const SizedBox(height: 20),
            ],

            Text(
              'My Computers',
              style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 10),

            if (hostsAsync.isLoading)
              const Padding(
                padding: EdgeInsets.all(32),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (pairedHosts.isEmpty)
              _EmptyPairedCard(onPairTap: () => context.push('/pair'))
            else
              for (final host in pairedHosts) ...[
                _PairedPcCard(
                  host: host,
                  discovered: discoveredById[host.hostId.toUpperCase()],
                  isActiveSession: session.isConnected && session.host?.hostId == host.hostId,
                  onConnect: () {
                    final disc = discoveredById[host.hostId.toUpperCase()];
                    final updated = disc != null
                        ? host.copyWith(
                            hostName: disc.hostName,
                            lastWsUrl: disc.wsUrl,
                            lastIpAddress: disc.ipAddress,
                            wsPort: disc.wsPort,
                          )
                        : host;
                    if (disc != null) {
                      ref.read(trustedHostsProvider.notifier).upsert(updated);
                    }
                    context.push('/connect/${host.hostId}', extra: updated);
                  },
                  onEditIp: () => _showEditIpDialog(context, ref, host),
                  onForget: () => _confirmForget(context, ref, host),
                ),
                const SizedBox(height: 12),
              ],

            if (unpairedDiscovered.isNotEmpty) ...[
              const SizedBox(height: 20),
              Text(
                'Nearby on Wi-Fi',
                style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 10),
              for (final pc in unpairedDiscovered) ...[
                Card(
                  child: ListTile(
                    contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                    leading: CircleAvatar(
                      backgroundColor: theme.colorScheme.primary.withValues(alpha: 0.14),
                      child: Icon(Icons.wifi_find_rounded, color: theme.colorScheme.primary),
                    ),
                    title: Text(pc.hostName, style: const TextStyle(fontWeight: FontWeight.w600)),
                    subtitle: Text('${pc.hostId}  •  ${pc.ipAddress}'),
                    trailing: FilledButton.tonal(
                      onPressed: () => context.push('/pair', extra: pc),
                      child: const Text('Pair'),
                    ),
                  ),
                ),
                const SizedBox(height: 10),
              ],
            ],
          ],
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push('/pair'),
        icon: const Icon(Icons.qr_code_scanner_rounded),
        label: const Text('Pair PC'),
      ),
    );
  }

  Future<void> _showEditIpDialog(BuildContext context, WidgetRef ref, TrustedHost host) async {
    final ipCtrl = TextEditingController(text: host.lastIpAddress ?? _extractIp(host.lastWsUrl));
    final result = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Set PC LAN IP'),
        content: TextField(
          controller: ipCtrl,
          keyboardType: TextInputType.url,
          decoration: const InputDecoration(
            labelText: 'Windows PC IPv4 on Wi-Fi',
            hintText: '192.168.1.50',
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, ipCtrl.text.trim()), child: const Text('Save')),
        ],
      ),
    );
    if (result != null && result.isNotEmpty) {
      final wsUrl = result.startsWith('ws://') ? result : 'ws://$result:${host.wsPort}/ws';
      await ref.read(trustedHostsProvider.notifier).upsert(
            host.copyWith(lastIpAddress: result, lastWsUrl: wsUrl),
          );
    }
  }

  Future<void> _confirmForget(BuildContext context, WidgetRef ref, TrustedHost host) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Remove ${host.hostName}?'),
        content: const Text('You will need to scan the QR code or enter a pairing code again to reconnect.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: AppColors.danger),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Remove'),
          ),
        ],
      ),
    );
    if (confirm == true) {
      await ref.read(trustedHostsProvider.notifier).remove(host.hostId);
    }
  }

  Future<void> _showCloudSettingsDialog(BuildContext context, WidgetRef ref) async {
    final current = ref.read(cloudSettingsProvider);
    var selectedEnv = current.environment;
    final urlCtrl = TextEditingController(text: current.signalingUrl);
    final stunCtrl = TextEditingController(text: current.stunUrl);

    final saved = await showDialog<CloudEndpointSettings>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => AlertDialog(
          title: const Text('Remote Cloud WAN (Km-Away)'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'When on mobile data or remote Wi-Fi, AnyRemote automatically tries LAN first and fails over to your Signaling Server.',
                  style: TextStyle(fontSize: 12),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<ConnectivityEnvironment>(
                  initialValue: selectedEnv,
                  decoration: const InputDecoration(labelText: 'Network Mode'),
                  items: const [
                    DropdownMenuItem(value: ConnectivityEnvironment.lanOnly, child: Text('LAN Only (Same Wi-Fi)')),
                    DropdownMenuItem(value: ConnectivityEnvironment.production, child: Text('Production Cloud (WSS)')),
                    DropdownMenuItem(value: ConnectivityEnvironment.cloudStaging, child: Text('Cloud Staging (WSS)')),
                    DropdownMenuItem(value: ConnectivityEnvironment.localDev, child: Text('Local Dev (ws://)')),
                  ],
                  onChanged: (val) {
                    if (val != null) setModalState(() => selectedEnv = val);
                  },
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: urlCtrl,
                  keyboardType: TextInputType.url,
                  decoration: const InputDecoration(
                    labelText: 'Signaling Server URL',
                    hintText: 'wss://signal.example.com/ws',
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: stunCtrl,
                  keyboardType: TextInputType.url,
                  decoration: const InputDecoration(
                    labelText: 'Fallback STUN URL',
                    hintText: 'stun:stun.l.google.com:19302',
                  ),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            FilledButton(
              onPressed: () {
                final url = urlCtrl.text.trim();
                if ((selectedEnv == ConnectivityEnvironment.production ||
                        selectedEnv == ConnectivityEnvironment.cloudStaging) &&
                    !url.toLowerCase().startsWith('wss://')) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Production/Staging requires a wss:// URL.')),
                  );
                  return;
                }
                Navigator.pop(
                  ctx,
                  CloudEndpointSettings(
                    environment: selectedEnv,
                    signalingUrl: url,
                    stunUrl: stunCtrl.text.trim(),
                  ),
                );
              },
              child: const Text('Save'),
            ),
          ],
        ),
      ),
    );
    if (saved != null) {
      await ref.read(cloudSettingsProvider.notifier).update(saved);
    }
  }

  static String _extractIp(String wsUrl) {
    return Uri.tryParse(wsUrl)?.host ?? '';
  }
}

class _IdentityChipRow extends StatelessWidget {
  final String deviceId;
  const _IdentityChipRow({required this.deviceId});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: () {
        Clipboard.setData(ClipboardData(text: deviceId));
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Copied Device ID $deviceId'), duration: const Duration(seconds: 2)),
        );
      },
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          color: theme.colorScheme.surfaceContainerHighest.withValues(alpha: 0.45),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(
          children: [
            Icon(Icons.verified_user_rounded, size: 17, color: theme.colorScheme.primary),
            const SizedBox(width: 8),
            Text(
              'Mobile ID: $deviceId',
              style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600),
            ),
            const Spacer(),
            Icon(Icons.copy_rounded, size: 15, color: theme.colorScheme.onSurfaceVariant),
          ],
        ),
      ),
    );
  }
}

class _CloudStatusChip extends StatelessWidget {
  final CloudEndpointSettings settings;
  final VoidCallback onTap;

  const _CloudStatusChip({required this.settings, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final configured = settings.isCloudConfigured;
    final hostLabel = configured ? (Uri.tryParse(settings.signalingUrl)?.host ?? settings.signalingUrl) : '';

    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
        decoration: BoxDecoration(
          color: configured
              ? AppColors.success.withValues(alpha: 0.10)
              : theme.colorScheme.surfaceContainerHighest.withValues(alpha: 0.35),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: configured ? AppColors.success.withValues(alpha: 0.35) : Colors.transparent,
          ),
        ),
        child: Row(
          children: [
            Icon(
              configured ? Icons.public_rounded : Icons.wifi_rounded,
              size: 16,
              color: configured ? AppColors.success : theme.colorScheme.onSurfaceVariant,
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                configured
                    ? 'Remote Access Ready ($hostLabel)'
                    : 'Same Wi-Fi Ready • Tap to add Cloud Server',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.bodySmall?.copyWith(
                  fontWeight: FontWeight.w600,
                  color: configured ? AppColors.success : theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ),
            Icon(Icons.tune_rounded, size: 15, color: theme.colorScheme.onSurfaceVariant),
          ],
        ),
      ),
    );
  }
}

class _ActiveSessionBanner extends StatelessWidget {
  final TrustedHost host;
  final int width;
  final int height;
  final int fps;
  final VoidCallback onResume;
  final VoidCallback onDisconnect;

  const _ActiveSessionBanner({
    required this.host,
    required this.width,
    required this.height,
    required this.fps,
    required this.onResume,
    required this.onDisconnect,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      color: AppColors.success.withValues(alpha: 0.14),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: AppColors.success),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          children: [
            const Icon(Icons.cast_connected_rounded, color: AppColors.success),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Live: ${host.hostName}', style: const TextStyle(fontWeight: FontWeight.w700)),
                  Text('${width}x$height @ $fps FPS', style: const TextStyle(fontSize: 12)),
                ],
              ),
            ),
            TextButton(onPressed: onDisconnect, child: const Text('End')),
            const SizedBox(width: 4),
            FilledButton(onPressed: onResume, child: const Text('Open')),
          ],
        ),
      ),
    );
  }
}

class _PairedPcCard extends StatelessWidget {
  final TrustedHost host;
  final DiscoveredPc? discovered;
  final bool isActiveSession;
  final VoidCallback onConnect;
  final VoidCallback onEditIp;
  final VoidCallback onForget;

  const _PairedPcCard({
    required this.host,
    required this.discovered,
    required this.isActiveSession,
    required this.onConnect,
    required this.onEditIp,
    required this.onForget,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isOnlineLan = discovered != null;
    final endpointIp = discovered?.ipAddress ?? host.lastIpAddress ?? Uri.tryParse(host.lastWsUrl)?.host ?? 'No IP';

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(
                    color: (isOnlineLan ? AppColors.success : theme.colorScheme.primary).withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Icon(
                    Icons.computer_rounded,
                    color: isOnlineLan ? AppColors.success : theme.colorScheme.primary,
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        discovered?.hostName ?? host.hostName,
                        style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${host.hostId}  •  $endpointIp',
                        style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                      ),
                    ],
                  ),
                ),
                PopupMenuButton<String>(
                  onSelected: (v) {
                    if (v == 'ip') onEditIp();
                    if (v == 'forget') onForget();
                  },
                  itemBuilder: (_) => const [
                    PopupMenuItem(value: 'ip', child: Text('Edit LAN IP Address')),
                    PopupMenuItem(value: 'forget', child: Text('Forget Paired PC')),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                  decoration: BoxDecoration(
                    color: (isOnlineLan ? AppColors.success : theme.colorScheme.surfaceContainerHighest)
                        .withValues(alpha: isOnlineLan ? 0.16 : 0.7),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        width: 7,
                        height: 7,
                        decoration: BoxDecoration(
                          color: isOnlineLan ? AppColors.success : theme.colorScheme.outline,
                          shape: BoxShape.circle,
                        ),
                      ),
                      const SizedBox(width: 6),
                      Text(
                        isOnlineLan ? 'Wi-Fi Ready' : 'Saved Endpoint',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: isOnlineLan ? AppColors.success : theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                const Spacer(),
                FilledButton.icon(
                  onPressed: onConnect,
                  icon: Icon(isActiveSession ? Icons.open_in_full_rounded : Icons.play_arrow_rounded, size: 18),
                  label: Text(isActiveSession ? 'Resume' : 'Connect'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _EmptyPairedCard extends StatelessWidget {
  final VoidCallback onPairTap;
  const _EmptyPairedCard({required this.onPairTap});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 28),
        child: Column(
          children: [
            Icon(Icons.phonelink_setup_rounded, size: 44, color: theme.colorScheme.primary),
            const SizedBox(height: 12),
            Text(
              'No PC Paired Yet',
              style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 6),
            Text(
              'Open AnyRemote on your Windows PC and click "Pair Device" to scan the QR code or enter the 6-digit code.',
              textAlign: TextAlign.center,
              style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant),
            ),
            const SizedBox(height: 16),
            FilledButton.icon(
              onPressed: onPairTap,
              icon: const Icon(Icons.qr_code_scanner_rounded),
              label: const Text('Scan QR or Enter Code'),
            ),
          ],
        ),
      ),
    );
  }
}
