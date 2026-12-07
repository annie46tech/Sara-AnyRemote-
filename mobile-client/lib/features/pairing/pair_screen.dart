import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../core/config/connectivity_config.dart';
import '../../core/crypto/base_codecs.dart';
import '../../core/crypto/device_identity.dart';
import '../../core/network/lan_signaling_client.dart';
import '../../core/network/mdns_discovery.dart';
import '../../core/protocol/pairing_uri.dart';
import '../../core/storage/trust_store.dart';

class PairScreen extends ConsumerStatefulWidget {
  final DiscoveredPc? prefilledPc;

  const PairScreen({super.key, this.prefilledPc});

  @override
  ConsumerState<PairScreen> createState() => _PairScreenState();
}

class _PairScreenState extends ConsumerState<PairScreen> with SingleTickerProviderStateMixin {
  late final TabController _tabs;
  final MobileScannerController _scannerCtrl = MobileScannerController(
    detectionSpeed: DetectionSpeed.normal,
    formats: const [BarcodeFormat.qrCode],
  );
  final TextEditingController _ipCtrl = TextEditingController();
  final TextEditingController _portCtrl = TextEditingController(text: '47832');
  final TextEditingController _codeCtrl = TextEditingController();

  bool _isBusy = false;
  bool _qrHandled = false;
  String? _statusText;
  String? _sasCode;
  String? _errorText;
  bool _torchOn = false;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 2, vsync: this, initialIndex: widget.prefilledPc != null ? 1 : 0);
    if (widget.prefilledPc != null) {
      _ipCtrl.text = widget.prefilledPc!.ipAddress;
      _portCtrl.text = widget.prefilledPc!.wsPort.toString();
    }
  }

  @override
  void dispose() {
    _tabs.dispose();
    _scannerCtrl.dispose();
    _ipCtrl.dispose();
    _portCtrl.dispose();
    _codeCtrl.dispose();
    super.dispose();
  }

  Future<void> _handleQrDetect(BarcodeCapture capture) async {
    if (_isBusy || _qrHandled) return;
    final raw = capture.barcodes.firstOrNull?.rawValue;
    if (raw == null || raw.isEmpty) return;

    _qrHandled = true;
    setState(() {
      _isBusy = true;
      _errorText = null;
      _statusText = 'Verifying Host QR cryptographic signature...';
      _sasCode = null;
    });

    LanSignalingClient? client;
    try {
      final parsed = await PairingUriData.parseAndVerify(raw);
      if (parsed.isExpired) {
        throw StateError('Pairing QR code expired. Generate a fresh code on Windows.');
      }

      final identity = await ref.read(deviceIdentityProvider.future);
      final sas = await DeviceIdentity.computeShortAuthString(
        hostEd25519PublicKey: parsed.hostEd25519Pub,
        clientEd25519PublicKey: identity.ed25519PublicKey,
        sharedSecretBytes: utf8.encode(parsed.pairingSecretB64Url),
      );

      setState(() {
        _sasCode = '${sas.substring(0, 3)} ${sas.substring(3)}';
        _statusText = 'Waiting for approval on ${parsed.hostName}...';
      });

      client = LanSignalingClient(identity);
      final isCloudQr = parsed.signalingUrl.startsWith('wss://');
      if (isCloudQr) {
        final curCloud = ref.read(cloudSettingsProvider);
        if (!curCloud.isCloudConfigured) {
          await ref.read(cloudSettingsProvider.notifier).update(CloudEndpointSettings(
                environment: ConnectivityEnvironment.production,
                signalingUrl: parsed.signalingUrl,
                stunUrl: curCloud.stunUrl,
              ));
        }
        await client.connectCloudAndAuthenticate(
          wsUrl: parsed.signalingUrl,
          targetHostId: parsed.hostId,
          targetHostName: parsed.hostName,
          targetHostEd25519Pub: parsed.hostEd25519Pub,
          targetHostX25519Pub: parsed.hostX25519Pub,
          clientName: _deviceLabel(),
        );
      } else {
        await client.connect(parsed.signalingUrl);
      }

      final result = await client.sendPairRequest(
        clientName: _deviceLabel(),
        platform: Platform.isIOS ? 'ios' : 'android',
        pairingSecretOrManualCode: parsed.pairingSecretB64Url,
      );

      if (!result.approved) {
        throw StateError(result.rejectReason ?? 'Pairing was declined on Windows PC.');
      }

      final parsedUri = Uri.tryParse(parsed.signalingUrl);
      final hostRecord = TrustedHost(
        hostId: parsed.hostId,
        hostName: parsed.hostName,
        ed25519PubB64Url: toBase64Url(parsed.hostEd25519Pub),
        x25519PubB64Url: toBase64Url(parsed.hostX25519Pub),
        lastWsUrl: parsed.signalingUrl,
        lastIpAddress: parsedUri?.host,
        wsPort: (parsedUri != null && parsedUri.hasPort) ? parsedUri.port : 47832,
        pairedAtUtc: DateTime.now().toUtc(),
        lastSeenUtc: DateTime.now().toUtc(),
      );

      await ref.read(trustedHostsProvider.notifier).upsert(hostRecord);
      if (mounted) {
        context.go('/connect/${hostRecord.hostId}', extra: hostRecord);
      }
    } catch (e) {
      _qrHandled = false;
      if (mounted) {
        setState(() {
          _isBusy = false;
          _errorText = e.toString().replaceFirst('Bad state: ', '');
          _statusText = null;
          _sasCode = null;
        });
      }
    } finally {
      await client?.dispose();
    }
  }

  Future<void> _submitManualPair() async {
    final target = _ipCtrl.text.trim();
    final port = int.tryParse(_portCtrl.text.trim()) ?? 47832;
    final code = _codeCtrl.text.replaceAll(RegExp(r'\s+'), '');

    if (target.isEmpty) {
      setState(() => _errorText = 'Enter your Windows PC Wi-Fi IP or PC ID (e.g. PC-XXXX-XXXX).');
      return;
    }
    if (code.length != 6) {
      setState(() => _errorText = 'Enter the 6-digit pairing code shown on Windows.');
      return;
    }

    final isCloudHostId = target.toUpperCase().startsWith('PC-');
    final cloudCfg = ref.read(cloudSettingsProvider);
    if (isCloudHostId && !cloudCfg.isCloudConfigured) {
      setState(() => _errorText = 'Configure your Cloud Signaling URL on Home (cloud icon) to pair by PC ID.');
      return;
    }

    setState(() {
      _isBusy = true;
      _errorText = null;
      _statusText = isCloudHostId
          ? 'Connecting via Cloud WAN to ${target.toUpperCase()}...'
          : 'Connecting to $target:$port...';
      _sasCode = null;
    });

    LanSignalingClient? client;
    try {
      final identity = await ref.read(deviceIdentityProvider.future);
      final wsUrl = isCloudHostId
          ? cloudCfg.signalingUrl.trim()
          : (target.startsWith('ws://') || target.startsWith('wss://') ? target : 'ws://$target:$port/ws');

      client = LanSignalingClient(identity);
      final ch = isCloudHostId
          ? await client.connectCloudAndAuthenticate(
              wsUrl: wsUrl,
              targetHostId: target.toUpperCase(),
              targetHostName: target.toUpperCase(),
              targetHostEd25519Pub: Uint8List(32),
              targetHostX25519Pub: Uint8List(32),
              clientName: _deviceLabel(),
            )
          : (wsUrl.startsWith('wss://')
              ? throw StateError('Enter your PC ID (PC-XXXX-XXXX) to pair over Cloud Signaling.')
              : await client.connect(wsUrl));

      setState(() {
        _statusText = 'Check ${ch.hostName} approval dialog and click Approve...';
      });

      final result = await client.sendPairRequest(
        clientName: _deviceLabel(),
        platform: Platform.isIOS ? 'ios' : 'android',
        pairingSecretOrManualCode: code,
      );

      if (!result.approved) {
        throw StateError(result.rejectReason ?? 'Pairing rejected on Windows PC.');
      }

      final hostRecord = TrustedHost(
        hostId: result.hostId,
        hostName: result.hostName,
        ed25519PubB64Url: toBase64Url(result.hostEd25519Pub),
        x25519PubB64Url: toBase64Url(result.hostX25519Pub),
        lastWsUrl: wsUrl,
        lastIpAddress: isCloudHostId ? null : target,
        wsPort: port,
        pairedAtUtc: DateTime.now().toUtc(),
        lastSeenUtc: DateTime.now().toUtc(),
      );

      await ref.read(trustedHostsProvider.notifier).upsert(hostRecord);
      if (mounted) {
        context.go('/connect/${hostRecord.hostId}', extra: hostRecord);
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _isBusy = false;
          _errorText = e.toString().replaceFirst('Bad state: ', '');
          _statusText = null;
        });
      }
    } finally {
      await client?.dispose();
    }
  }

  static String _deviceLabel() {
    if (Platform.isAndroid) return 'Android Phone';
    if (Platform.isIOS) return 'iPhone / iPad';
    return 'Mobile Device';
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final discovered = ref.watch(discoveredPcsProvider).value ?? const <DiscoveredPc>[];

    return Scaffold(
      appBar: AppBar(
        title: const Text('Pair Windows PC'),
        bottom: TabBar(
          controller: _tabs,
          tabs: const [
            Tab(icon: Icon(Icons.qr_code_scanner_rounded), text: 'Scan QR Code'),
            Tab(icon: Icon(Icons.pin_rounded), text: '6-Digit Code'),
          ],
        ),
      ),
      body: Stack(
        children: [
          TabBarView(
            controller: _tabs,
            children: [
              // Tab 1: QR Camera Scanner
              Column(
                children: [
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(24),
                        child: Stack(
                          fit: StackFit.expand,
                          children: [
                            MobileScanner(
                              controller: _scannerCtrl,
                              onDetect: _handleQrDetect,
                            ),
                            Center(
                              child: Container(
                                width: 230,
                                height: 230,
                                decoration: BoxDecoration(
                                  borderRadius: BorderRadius.circular(24),
                                  border: Border.all(color: theme.colorScheme.primary, width: 3),
                                ),
                              ),
                            ),
                            Positioned(
                              bottom: 16,
                              right: 16,
                              child: FloatingActionButton.small(
                                heroTag: 'torch',
                                onPressed: () async {
                                  await _scannerCtrl.toggleTorch();
                                  setState(() => _torchOn = !_torchOn);
                                },
                                child: Icon(_torchOn ? Icons.flash_on : Icons.flash_off),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(24, 0, 24, 28),
                    child: Text(
                      'Click "Pair New Device" in AnyRemote on your Windows PC and point your camera at the QR code.',
                      textAlign: TextAlign.center,
                      style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                    ),
                  ),
                ],
              ),

              // Tab 2: Manual IP + 6-digit code
              ListView(
                padding: const EdgeInsets.all(20),
                children: [
                  if (discovered.isNotEmpty) ...[
                    Text('Detected on Wi-Fi:', style: theme.textTheme.labelLarge),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final pc in discovered)
                          ActionChip(
                            avatar: const Icon(Icons.computer_rounded, size: 16),
                            label: Text('${pc.hostName} (${pc.ipAddress})'),
                            onPressed: () {
                              _ipCtrl.text = pc.ipAddress;
                              _portCtrl.text = pc.wsPort.toString();
                            },
                          ),
                      ],
                    ),
                    const SizedBox(height: 16),
                  ],
                  Row(
                    children: [
                      Expanded(
                        flex: 3,
                        child: TextField(
                          controller: _ipCtrl,
                          keyboardType: TextInputType.url,
                          decoration: const InputDecoration(
                            labelText: 'PC Wi-Fi IP or PC ID',
                            hintText: '192.168.1.50 or PC-XXXX-XXXX',
                            prefixIcon: Icon(Icons.lan_rounded),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: _portCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(labelText: 'Port'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: _codeCtrl,
                    keyboardType: TextInputType.number,
                    maxLength: 7,
                    style: const TextStyle(fontSize: 22, letterSpacing: 4, fontWeight: FontWeight.w700),
                    decoration: const InputDecoration(
                      labelText: '6-Digit Pairing Code',
                      hintText: '123 456',
                      prefixIcon: Icon(Icons.password_rounded),
                    ),
                  ),
                  const SizedBox(height: 16),
                  FilledButton.icon(
                    onPressed: _isBusy ? null : _submitManualPair,
                    icon: const Icon(Icons.link_rounded),
                    label: const Text('Send Pairing Request'),
                  ),
                ],
              ),
            ],
          ),

          if (_isBusy && _statusText != null)
            Positioned.fill(
              child: ColoredBox(
                color: Colors.black.withValues(alpha: 0.72),
                child: Center(
                  child: Card(
                    margin: const EdgeInsets.all(28),
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const CircularProgressIndicator(),
                          const SizedBox(height: 18),
                          Text(
                            _statusText!,
                            textAlign: TextAlign.center,
                            style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600),
                          ),
                          if (_sasCode != null) ...[
                            const SizedBox(height: 16),
                            Text('Verify Code Matches Windows:', style: theme.textTheme.bodySmall),
                            const SizedBox(height: 6),
                            Text(
                              _sasCode!,
                              style: TextStyle(
                                fontSize: 30,
                                fontWeight: FontWeight.w800,
                                letterSpacing: 3,
                                color: theme.colorScheme.primary,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),

          if (_errorText != null && !_isBusy)
            Positioned(
              left: 16,
              right: 16,
              bottom: 16,
              child: MaterialBanner(
                backgroundColor: AppColors.danger.withValues(alpha: 0.16),
                content: Text(_errorText!, style: const TextStyle(fontWeight: FontWeight.w500)),
                actions: [
                  TextButton(
                    onPressed: () => setState(() => _errorText = null),
                    child: const Text('Dismiss'),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
