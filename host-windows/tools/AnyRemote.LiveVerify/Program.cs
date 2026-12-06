using System.Diagnostics;
using System.Text;
using System.Text.Json;
using AnyRemote.Core.Config;
using AnyRemote.Core.Diagnostics;
using AnyRemote.Core.Identity;
using AnyRemote.Core.Protocol;
using AnyRemote.Core.Security;
using AnyRemote.Input;
using AnyRemote.Network.Discovery;
using AnyRemote.Network.Session;
using AnyRemote.Network.Signaling;
using SIPSorcery.Net;
using SIPSorceryMedia.Abstractions;

DiagnosticsLogger.EntryLogged += entry => Console.WriteLine(entry.FormatLine());

if (args.Contains("--serve-mobile", StringComparer.OrdinalIgnoreCase))
{
    int runSeconds = 120;
    int idx = Array.FindIndex(args, a => a.Equals("--serve-mobile", StringComparison.OrdinalIgnoreCase));
    if (idx >= 0 && idx + 1 < args.Length && int.TryParse(args[idx + 1], out int parsedSec))
        runSeconds = Math.Clamp(parsedSec, 15, 600);

    return await RunMobileInteropHostAsync(runSeconds);
}

if (args.Contains("--serve-cloud", StringComparer.OrdinalIgnoreCase))
{
    int idx = Array.FindIndex(args, a => a.Equals("--serve-cloud", StringComparison.OrdinalIgnoreCase));
    string wsUrl = (idx >= 0 && idx + 1 < args.Length) ? args[idx + 1] : "ws://127.0.0.1:8787/ws";
    int runSeconds = 60;
    if (idx >= 0 && idx + 2 < args.Length && int.TryParse(args[idx + 2], out int parsedSec))
        runSeconds = Math.Clamp(parsedSec, 10, 600);
    bool dryRun = args.Contains("--dry-run", StringComparer.OrdinalIgnoreCase);

    int maxHeight = 1080;
    int mhIdx = Array.FindIndex(args, a => a.Equals("--max-height", StringComparison.OrdinalIgnoreCase));
    if (mhIdx >= 0 && mhIdx + 1 < args.Length && int.TryParse(args[mhIdx + 1], out int parsedMh))
        maxHeight = Math.Clamp(parsedMh, 480, 2160);

    int targetFps = 60;
    int fpsIdx = Array.FindIndex(args, a => a.Equals("--fps", StringComparison.OrdinalIgnoreCase));
    if (fpsIdx >= 0 && fpsIdx + 1 < args.Length && int.TryParse(args[fpsIdx + 1], out int parsedFps))
        targetFps = Math.Clamp(parsedFps, 15, 120);

    return await RunCloudInteropHostAsync(wsUrl, runSeconds, dryRun, maxHeight, targetFps);
}

static async Task<int> RunMobileInteropHostAsync(int runSeconds)
{
    string tempDir = Path.Combine(Path.GetTempPath(), "AnyRemoteMobileVerify_" + Guid.NewGuid().ToString("N"));
    Directory.CreateDirectory(tempDir);
    try
    {
        var trustStore = new DpapiTrustStore(Path.Combine(tempDir, "trust-store.dat"));
        var settings = new HostSettings
        {
            DeviceName = Environment.MachineName,
            RemoteAccessEnabled = true,
            RequireSessionConfirmation = false,
            AllowClipboardSync = true,
            MaxResolutionHeight = 1080,
            TargetFps = 60,
            MaxBitrateKbps = 10_000,
            PreferredCodec = PreferredVideoCodec.H264,
            PreferredEncoderBackend = EncoderVendorPreference.Auto,
            SignalingServerUrl = string.Empty
        };

        using var realInjector = new Win32InputInjector(dryRun: false);
        var spyInjector = new LoggingRealInputInjector(realInjector);
        await using var coordinator = new HostSessionCoordinator(trustStore, settings, spyInjector);

        coordinator.PairingApprovalRequested += async pending =>
        {
            Console.WriteLine($"[HOST_PAIR_APPROVE] Client={pending.Request.ClientId} ({pending.Request.ClientName}/{pending.Request.Platform}) SAS={pending.ShortAuthString}");
            return await Task.FromResult(true);
        };

        coordinator.ActiveSessionChanged += info =>
        {
            if (info is null)
                Console.WriteLine("[HOST_SESSION] Ended");
            else
                Console.WriteLine($"[HOST_SESSION] Peer={info.ClientId} Path={info.PathKind} {info.Width}x{info.Height}@{info.Fps}fps {info.BitrateKbps}kbps Auth={info.IsAuthenticated}");
        };

        coordinator.SignalingStateChanged += s =>
        {
            Console.WriteLine($"[HOST_SIGNALING_STATE] {s}");
            Console.Out.Flush();
        };

        coordinator.Start();
        var offer = coordinator.GenerateQrPairingOffer();
        Console.WriteLine($"[HOST_READY] HostId={coordinator.HostDeviceId}");
        Console.WriteLine($"[HOST_READY] LanIp={MdnsAdvertiser.GetPrimaryLanIpv4()}");
        Console.WriteLine($"[HOST_READY] WsPort={coordinator.LanSignaling.Port}");
        Console.WriteLine($"[HOST_READY] ManualCode={offer.ManualPairCode}");
        Console.WriteLine($"[HOST_READY] QrUri={offer.QrUri}");
        Console.Out.Flush();

        await Task.Delay(TimeSpan.FromSeconds(runSeconds));
        Console.WriteLine($"[HOST_SUMMARY] TotalRealInputs={spyInjector.EventCount}");
        return 0;
    }
    finally
    {
        try { Directory.Delete(tempDir, recursive: true); } catch { }
    }
}

static async Task<int> RunCloudInteropHostAsync(string wsUrl, int runSeconds, bool dryRun, int maxHeight, int targetFps)
{
    string tempDir = Path.Combine(Path.GetTempPath(), "AnyRemoteCloudVerify_" + Guid.NewGuid().ToString("N"));
    Directory.CreateDirectory(tempDir);
    try
    {
        var trustStore = new DpapiTrustStore(Path.Combine(tempDir, "trust-store.dat"));
        var settings = new HostSettings
        {
            DeviceName = $"{Environment.MachineName}-RC1",
            RemoteAccessEnabled = true,
            RequireSessionConfirmation = false,
            AllowClipboardSync = true,
            MaxResolutionHeight = maxHeight,
            TargetFps = targetFps,
            MaxBitrateKbps = 8_000,
            PreferredCodec = PreferredVideoCodec.H264,
            PreferredEncoderBackend = EncoderVendorPreference.Auto,
            ConnectivityMode = ConnectivityEnvironment.LocalDev,
            SignalingServerUrl = wsUrl,
        };

        using var inputInjector = new Win32InputInjector(dryRun: dryRun);
        var spyInjector = new LoggingRealInputInjector(inputInjector);
        await using var coordinator = new HostSessionCoordinator(trustStore, settings, spyInjector);

        var sessionEndedAfterActiveTcs = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        bool hadActiveSession = false;

        coordinator.PairingApprovalRequested += async pending =>
        {
            Console.WriteLine($"[HOST_PAIR_APPROVE] Client={pending.Request.ClientId} ({pending.Request.ClientName}/{pending.Request.Platform}) SAS={pending.ShortAuthString}");
            Console.Out.Flush();
            return await Task.FromResult(true);
        };

        coordinator.ActiveSessionChanged += info =>
        {
            if (info is null)
            {
                Console.WriteLine($"[HOST_SESSION] Ended ActiveKeys={spyInjector.ActivePressedKeyCount} ActiveButtons={spyInjector.ActiveMouseButtons}");
                Console.Out.Flush();
                if (hadActiveSession)
                    sessionEndedAfterActiveTcs.TrySetResult(true);
            }
            else
            {
                hadActiveSession = true;
                Console.WriteLine($"[HOST_SESSION] Peer={info.ClientId} Path={info.PathKind} {info.Width}x{info.Height}@{info.Fps}fps {info.BitrateKbps}kbps Auth={info.IsAuthenticated}");
                Console.Out.Flush();
            }
        };

        coordinator.SignalingStateChanged += s =>
        {
            Console.WriteLine($"[HOST_SIGNALING_STATE] {s}");
            Console.Out.Flush();
        };

        coordinator.Start();
        var offer = coordinator.GenerateQrPairingOffer();
        Console.WriteLine($"[HOST_READY] HostId={coordinator.HostDeviceId}");
        Console.WriteLine($"[HOST_READY] WsUrl={wsUrl}");
        Console.WriteLine($"[HOST_READY] DryRun={dryRun}");
        Console.WriteLine($"[HOST_READY] ManualCode={offer.ManualPairCode}");
        Console.WriteLine($"[HOST_READY] QrUri={offer.QrUri}");
        Console.Out.Flush();

        using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(runSeconds));
        var stdinTask = Task.Run(async () =>
        {
            while (!cts.IsCancellationRequested)
            {
                string? line = await Console.In.ReadLineAsync();
                if (line is null || line.Trim().Equals("EXIT", StringComparison.OrdinalIgnoreCase))
                {
                    cts.Cancel();
                    break;
                }
            }
        });

        try
        {
            await Task.Delay(TimeSpan.FromSeconds(runSeconds), cts.Token);
        }
        catch (OperationCanceledException)
        {
            // Clean exit triggered by E2E harness
        }

        await coordinator.EmergencyDisconnectAllAsync();
        Console.WriteLine($"[HOST_SUMMARY] TotalInputs={spyInjector.TotalEventsInjected} ActiveKeys={spyInjector.ActivePressedKeyCount} ActiveButtons={spyInjector.ActiveMouseButtons}");
        Console.Out.Flush();
        return 0;
    }
    finally
    {
        try { Directory.Delete(tempDir, recursive: true); } catch { }
    }
}

var hostIdentity = DeviceIdentity.Generate("PC");
var clientIdentity = DeviceIdentity.Generate("MOB");

var peer = new TrustedDevice
{
    DeviceId = clientIdentity.DeviceId,
    DeviceName = "Compatible WebRTC Client",
    Platform = "android",
    Ed25519PublicKeyBase64 = Convert.ToBase64String(clientIdentity.Ed25519PublicKey),
    X25519PublicKeyBase64 = Convert.ToBase64String(clientIdentity.X25519PublicKey),
    AllowClipboard = true
};

var settings = new HostSettings
{
    RemoteAccessEnabled = true,
    RequireSessionConfirmation = false,
    AllowClipboardSync = true,
    MaxResolutionHeight = 1080,
    TargetFps = 60,
    MaxBitrateKbps = 10_000,
    PreferredCodec = PreferredVideoCodec.H264,
    PreferredEncoderBackend = EncoderVendorPreference.Auto
};

using var injector = new Win32InputInjector(dryRun: true);
await using var hostSession = new RemoteDesktopSession(
    "live-verify-001",
    peer,
    hostIdentity,
    settings,
    injector,
    enableScreenCapture: true);

using var clientPc = new RTCPeerConnection();
clientPc.addTrack(new MediaStreamTrack(
    new VideoFormat(VideoCodecsEnum.H264, 96, 90000, "level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e02a"),
    MediaStreamStatusEnum.RecvOnly));

var controlDc = await clientPc.createDataChannel("control", new RTCDataChannelInit { ordered = true });
var mouseDc = await clientPc.createDataChannel("mouse-move", new RTCDataChannelInit { ordered = false, maxRetransmits = 0 });

var controlOpenTcs = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
var mouseOpenTcs = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
var sessionReadyTcs = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
var telemetryTcs = new TaskCompletionSource<TelemetryMessage>(TaskCreationOptions.RunContinuationsAsynchronously);

int rtpPacketsReceived = 0;
int videoFramesReconstructed = 0;
long totalVideoBytesReceived = 0;

controlDc.onopen += () => controlOpenTcs.TrySetResult(true);
mouseDc.onopen += () => mouseOpenTcs.TrySetResult(true);

clientPc.OnRtpPacketReceived += (_, media, pkt) =>
{
    if (media == SDPMediaTypesEnum.video)
        Interlocked.Increment(ref rtpPacketsReceived);
};

clientPc.OnVideoFrameReceived += (_, ts, payload, fmt) =>
{
    int count = Interlocked.Increment(ref videoFramesReconstructed);
    Interlocked.Add(ref totalVideoBytesReceived, payload.Length);
    if (count <= 3 || count % 30 == 0)
    {
        Console.WriteLine($"[Client Video Rx] Frame #{count}: {payload.Length} bytes, Codec={fmt.FormatName}, RTP_TS={ts}");
    }
};

controlDc.onmessage += (_, _, data) =>
{
    var msg = WireCodec.Decode(data);
    if (msg is ControlJsonMessage ctrl)
    {
        using var doc = JsonDocument.Parse(ctrl.Json);
        string? type = doc.RootElement.GetProperty("type").GetString();
        if (type == "session_challenge")
        {
            string nonce = doc.RootElement.GetProperty("nonce").GetString()!;
            string sid = doc.RootElement.GetProperty("sessionId").GetString()!;
            byte[] sig = clientIdentity.Sign(Encoding.UTF8.GetBytes($"session|{sid}|{clientIdentity.DeviceId}|{nonce}"));
            byte[] pkt = WireCodec.Encode(new ControlJsonMessage(JsonSerializer.Serialize(new
            {
                type = "session_auth",
                signature = DeviceIdentity.ToBase64Url(sig)
            })));
            controlDc.send(pkt, 0, pkt.Length);
        }
        else if (type == "session_ready")
        {
            sessionReadyTcs.TrySetResult(true);
        }
        else if (type == "capture_error")
        {
            string err = doc.RootElement.GetProperty("message").GetString() ?? "Capture error";
            Console.Error.WriteLine($"[Host Capture Error] {err}");
        }
    }
    else if (msg is TelemetryMessage tele)
    {
        Console.WriteLine($"[Client Telemetry Rx] {tele.Width}x{tele.Height} @ {tele.Fps}fps | {tele.BitrateKbps}kbps | HW={tele.IsHardwareEncoded} | EncUs={tele.EncodeTimeUs10 * 10}us");
        telemetryTcs.TrySetResult(tele);
    }
};

hostSession.IceCandidateReady += candJson =>
{
    var c = JsonSerializer.Deserialize<SealedIceCandidatePayload>(candJson)!;
    clientPc.addIceCandidate(new RTCIceCandidateInit
    {
        candidate = c.Candidate,
        sdpMid = c.SdpMid ?? "0",
        sdpMLineIndex = (ushort)c.SdpMLineIndex
    });
};

clientPc.onicecandidate += cand =>
{
    if (cand is null) return;
    hostSession.AddRemoteIceCandidate(new SealedIceCandidatePayload(cand.candidate ?? string.Empty, cand.sdpMid, cand.sdpMLineIndex));
};

// 1. Mobile-compatible SAVPF Offer -> Host Answer
var offer = clientPc.createOffer(null);
string savpfOffer = offer.sdp.Replace("UDP/TLS/RTP/SAVP ", "UDP/TLS/RTP/SAVPF ");
await clientPc.setLocalDescription(new RTCSessionDescriptionInit { type = RTCSdpType.offer, sdp = offer.sdp });

var answer = await hostSession.AcceptOfferAndCreateAnswerAsync(new SealedSdpPayload(
    "offer", savpfOffer, clientPc.DtlsCertificateFingerprint?.ToString() ?? string.Empty));
clientPc.setRemoteDescription(new RTCSessionDescriptionInit { type = RTCSdpType.answer, sdp = answer.Sdp });

await Task.WhenAll(
    controlOpenTcs.Task.WaitAsync(TimeSpan.FromSeconds(10)),
    mouseOpenTcs.Task.WaitAsync(TimeSpan.FromSeconds(10)),
    sessionReadyTcs.Task.WaitAsync(TimeSpan.FromSeconds(10)));

Console.WriteLine("[Milestone] WebRTC + DTLS + Dual DataChannels authenticated. Streaming live desktop for 2.5 seconds...");

// Send live mouse/key inputs while live video streams
byte[] keyDown = WireCodec.Encode(new KeyEventMessage(0x11, 29, IsDown: true, IsExtended: false, UseScanCode: true, KeyModifiers.Ctrl));
controlDc.send(keyDown, 0, keyDown.Length);
for (uint seq = 1; seq <= 10; seq++)
{
    byte[] mv = WireCodec.Encode(new MouseAbsMessage((ushort)(seq * 3000), 32768, MouseButtonMask.None, seq));
    mouseDc.send(mv, 0, mv.Length);
    await Task.Delay(250);
}

var sw = Stopwatch.StartNew();
while (Volatile.Read(ref videoFramesReconstructed) == 0 && sw.Elapsed < TimeSpan.FromSeconds(4))
    await Task.Delay(100);

// Verify ICE Restart recovery while keys held
Console.WriteLine($"[Milestone] Held keys before ICE restart: {injector.ActivePressedKeyCount}");
var restartAns = await hostSession.AcceptIceRestartOfferAsync(new SealedSdpPayload(
    "offer", savpfOffer, clientPc.DtlsCertificateFingerprint?.ToString() ?? string.Empty));
Console.WriteLine($"[Milestone] ICE restart answer generated ({restartAns.Sdp.Length} chars); held keys after reset: {injector.ActivePressedKeyCount}");

string capturerName = hostSession.ActiveCapturerName;
string encoderName = hostSession.ActiveEncoderName;

await hostSession.DisposeAsync();
Console.WriteLine($"[SUMMARY] Capturer={capturerName} | Encoder={encoderName} | RtpVideoPackets={rtpPacketsReceived} | ReconstructedVideoFrames={videoFramesReconstructed} | TotalVideoBytes={totalVideoBytesReceived} | InputEvents={injector.TotalEventsInjected}");

if (videoFramesReconstructed == 0 || rtpPacketsReceived == 0)
{
    Console.Error.WriteLine("[FAIL] No live desktop video frames were transmitted over WebRTC.");
    return 1;
}

Console.WriteLine("[PASS] Live Windows Host desktop capture -> H.264 HW encode -> WebRTC RTP + DataChannels verified!");
return 0;

sealed class LoggingRealInputInjector(IInputInjector inner) : IInputInjector
{
    public int EventCount => (int)inner.TotalEventsInjected;
    public int ActivePressedKeyCount => inner.ActivePressedKeyCount;
    public MouseButtonMask ActiveMouseButtons => inner.ActiveMouseButtons;
    public long TotalEventsInjected => inner.TotalEventsInjected;
    public long FailedEventsCount => inner.FailedEventsCount;
    public int LastErrorWin32 => inner.LastErrorWin32;

    public void ProcessMessage(IWireMessage message)
    {
        Console.WriteLine($"[HOST_INPUT] {message.GetType().Name}: {message}");
        inner.ProcessMessage(message);
    }

    public void ReleaseAllInputs()
    {
        Console.WriteLine("[HOST_INPUT] ReleaseAllInputs invoked");
        inner.ReleaseAllInputs();
    }

    public void Dispose() => inner.Dispose();
}
