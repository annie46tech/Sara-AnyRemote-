using System.Collections.Concurrent;
using System.Text;
using System.Text.Json;
using AnyRemote.Core.Config;
using AnyRemote.Core.Identity;
using AnyRemote.Core.Protocol;
using AnyRemote.Core.Security;
using AnyRemote.Input;
using AnyRemote.Network.Discovery;
using AnyRemote.Network.Session;
using AnyRemote.Network.Signaling;
using SIPSorcery.Net;
using SIPSorceryMedia.Abstractions;
using Xunit;

namespace AnyRemote.Tests;

public sealed class WebRtcLoopbackTests
{
    [Fact]
    public async Task MobileOffererSavpfFlow_EstablishesDtlsSrtpBidirectionalChannelsAndReleasesKeysOnDisconnect()
    {
        var hostIdentity = DeviceIdentity.Generate("PC");
        var clientIdentity = DeviceIdentity.Generate("MOB");

        var peerRecord = new TrustedDevice
        {
            DeviceId = clientIdentity.DeviceId,
            DeviceName = "Android Test Client",
            Platform = "android",
            Ed25519PublicKeyBase64 = Convert.ToBase64String(clientIdentity.Ed25519PublicKey),
            X25519PublicKeyBase64 = Convert.ToBase64String(clientIdentity.X25519PublicKey)
        };

        var settings = new HostSettings
        {
            RemoteAccessEnabled = true,
            RequireSessionConfirmation = false,
            AllowClipboardSync = true,
            MaxResolutionHeight = 1080,
            TargetFps = 60,
            PreferredCodec = PreferredVideoCodec.H264
        };

        using var inputInjector = new Win32InputInjector(dryRun: true);
        await using var hostSession = new RemoteDesktopSession(
            "sess-savpf-1",
            peerRecord,
            hostIdentity,
            settings,
            inputInjector,
            enableScreenCapture: false);

        // Compatible WebRTC Offerer (emulates flutter_webrtc / libwebrtc: SAVPF + pre-created DataChannels)
        using var clientPc = new RTCPeerConnection();
        clientPc.addTrack(new MediaStreamTrack(
            new VideoFormat(VideoCodecsEnum.H264, 96, 90000, "level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e02a"),
            MediaStreamStatusEnum.RecvOnly));

        var controlDc = await clientPc.createDataChannel("control", new RTCDataChannelInit { ordered = true });
        var mouseMoveDc = await clientPc.createDataChannel("mouse-move", new RTCDataChannelInit { ordered = false, maxRetransmits = 0 });

        var controlOpenTcs = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        var mouseOpenTcs = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        var sessionReadyTcs = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        var dtlsVerifiedTcs = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        var logEvents = new ConcurrentQueue<string>();

        controlDc.onopen += () => controlOpenTcs.TrySetResult(true);
        mouseMoveDc.onopen += () => mouseOpenTcs.TrySetResult(true);

        clientPc.ondtlsstatechange += info =>
        {
            logEvents.Enqueue($"client-dtls:{info.State}");
            if (info.State == RTCDtlsTransportState.connected)
                dtlsVerifiedTcs.TrySetResult(true);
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
                    string sessionId = doc.RootElement.GetProperty("sessionId").GetString()!;
                    byte[] sig = clientIdentity.Sign(Encoding.UTF8.GetBytes($"session|{sessionId}|{clientIdentity.DeviceId}|{nonce}"));
                    string authJson = JsonSerializer.Serialize(new
                    {
                        type = "session_auth",
                        signature = DeviceIdentity.ToBase64Url(sig)
                    });
                    byte[] pkt = WireCodec.Encode(new ControlJsonMessage(authJson));
                    controlDc.send(pkt, 0, pkt.Length);
                }
                else if (type == "session_ready")
                {
                    sessionReadyTcs.TrySetResult(true);
                }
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

        // 1. Mobile creates SAVPF Offer (mimicking flutter_webrtc createOffer)
        var offer = clientPc.createOffer(null);
        // Ensure SAVPF compatibility test (replace SAVP with SAVPF as libwebrtc emits)
        string savpfOfferSdp = offer.sdp.Replace("UDP/TLS/RTP/SAVP ", "UDP/TLS/RTP/SAVPF ");
        await clientPc.setLocalDescription(new RTCSessionDescriptionInit { type = RTCSdpType.offer, sdp = offer.sdp });

        // 2. Host accepts SAVPF Offer and generates Answer
        var answer = await hostSession.AcceptOfferAndCreateAnswerAsync(new SealedSdpPayload(
            "offer",
            savpfOfferSdp,
            clientPc.DtlsCertificateFingerprint?.ToString() ?? string.Empty));

        Assert.Contains("H264/90000", answer.Sdp);
        Assert.Contains("a=fingerprint:sha-256", answer.Sdp);

        var setAnswerResult = clientPc.setRemoteDescription(new RTCSessionDescriptionInit { type = RTCSdpType.answer, sdp = answer.Sdp });
        Assert.Equal(SetDescriptionResultEnum.OK, setAnswerResult);

        await Task.WhenAll(
            controlOpenTcs.Task.WaitAsync(TimeSpan.FromSeconds(10)),
            mouseOpenTcs.Task.WaitAsync(TimeSpan.FromSeconds(10)),
            dtlsVerifiedTcs.Task.WaitAsync(TimeSpan.FromSeconds(10)));

        Assert.True(await sessionReadyTcs.Task.WaitAsync(TimeSpan.FromSeconds(10)));
        Assert.True(hostSession.IsAuthenticated);

        // 3. Test bidirectional DataChannels: hold Ctrl key over control, move mouse over mouse-move
        byte[] ctrlDown = WireCodec.Encode(new KeyEventMessage(0x11, 29, IsDown: true, IsExtended: false, UseScanCode: true, KeyModifiers.Ctrl));
        controlDc.send(ctrlDown, 0, ctrlDown.Length);

        byte[] move1 = WireCodec.Encode(new MouseAbsMessage(32768, 32768, MouseButtonMask.None, Sequence: 10));
        mouseMoveDc.send(move1, 0, move1.Length);

        for (int i = 0; i < 30 && inputInjector.ActivePressedKeyCount == 0; i++)
            await Task.Delay(50);

        Assert.Equal(1, inputInjector.ActivePressedKeyCount);
        Assert.True(inputInjector.TotalEventsInjected >= 1);

        // 4. Test ICE Restart Offer/Answer handling
        var restartAnswer = await hostSession.AcceptIceRestartOfferAsync(new SealedSdpPayload(
            "offer",
            savpfOfferSdp,
            clientPc.DtlsCertificateFingerprint?.ToString() ?? string.Empty));
        Assert.Contains("a=fingerprint:sha-256", restartAnswer.Sdp);
        Assert.Equal(0, inputInjector.ActivePressedKeyCount); // Released during ICE restart!

        // 5. Hold Left mouse button, then terminate session and verify Stuck-Key Guard releases it
        byte[] btnDown = WireCodec.Encode(new MouseButtonMessage(RemoteMouseButton.Left, IsDown: true));
        controlDc.send(btnDown, 0, btnDown.Length);
        for (int i = 0; i < 30 && !inputInjector.ActiveMouseButtons.HasFlag(MouseButtonMask.Left); i++)
            await Task.Delay(50);
        Assert.True(inputInjector.ActiveMouseButtons.HasFlag(MouseButtonMask.Left));

        await hostSession.DisposeAsync();
        Assert.Equal(MouseButtonMask.None, inputInjector.ActiveMouseButtons);
        Assert.Equal(0, inputInjector.ActivePressedKeyCount);
    }

    [Fact]
    public void MdnsAdvertiser_BuildsValidServicePacketWithoutOpenControlPort()
    {
        var mdns = new MdnsAdvertiser("PC-ABCD-1234", "DevPC");
        byte[] packet = mdns.BuildAnnouncementPacket(System.Net.IPAddress.Parse("192.168.1.50"));
        Assert.True(packet.Length > 40);
        string ascii = Encoding.ASCII.GetString(packet);
        Assert.Contains("_anyremote", ascii);
        Assert.Contains("PC-ABCD-1234", ascii);
    }

    [Fact]
    public void MdnsAdvertiser_IncludesLanSignalingPortInTxtWhenConfigured()
    {
        var mdns = new MdnsAdvertiser("PC-ABCD-1234", "DevPC", LanSignalingServer.DefaultPort);
        byte[] packet = mdns.BuildAnnouncementPacket(System.Net.IPAddress.Parse("192.168.1.50"));
        string ascii = Encoding.ASCII.GetString(packet);
        Assert.Contains($"ws={LanSignalingServer.DefaultPort}", ascii);
    }

    [Fact]
    public async Task LanSignalingServer_RejectsUnauthenticatedOffersAndBrokersPairingAndAuth()
    {
        string tempDir = Path.Combine(Path.GetTempPath(), "AnyRemoteLanSigTest_" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(tempDir);
        try
        {
            var clientIdentity = DeviceIdentity.Generate("MOB");
            var trustStore = new DpapiTrustStore(Path.Combine(tempDir, "trust-store.dat"));
            var hostIdentity = trustStore.HostIdentity;
            var settings = new HostSettings { DeviceName = "TestWinHost", RequireSessionConfirmation = false };
            using var injector = new Win32InputInjector(dryRun: true);

            await using var coordinator = new HostSessionCoordinator(trustStore, settings, injector, lanSignalingPort: 0);
            coordinator.PairingApprovalRequested += _ => Task.FromResult(true);
            coordinator.Start();

            Assert.True(coordinator.LanSignaling.IsListening);
            Assert.True(coordinator.LanSignaling.Port > 0);

            var qrOffer = coordinator.GenerateQrPairingOffer();
            Assert.Contains($":{coordinator.LanSignaling.Port}/ws", Uri.UnescapeDataString(qrOffer.QrUri));

            using var ws = new System.Net.WebSockets.ClientWebSocket();
            ws.Options.Proxy = null;
            await ws.ConnectAsync(new Uri($"ws://127.0.0.1:{coordinator.LanSignaling.Port}/ws"), CancellationToken.None);

            static async Task<SignalingEnvelope> RecvAsync(System.Net.WebSockets.ClientWebSocket socket)
            {
                var buf = new byte[16 * 1024];
                var res = await socket.ReceiveAsync(buf, CancellationToken.None);
                string json = Encoding.UTF8.GetString(buf, 0, res.Count);
                return JsonSerializer.Deserialize<SignalingEnvelope>(json)!;
            }

            static Task SendAsync(System.Net.WebSockets.ClientWebSocket socket, SignalingEnvelope env)
            {
                byte[] bytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(env));
                return socket.SendAsync(bytes, System.Net.WebSockets.WebSocketMessageType.Text, true, CancellationToken.None);
            }

            // 1. Server immediately sends auth_challenge
            var challenge = await RecvAsync(ws);
            Assert.Equal("auth_challenge", challenge.Type);
            Assert.Equal(hostIdentity.DeviceId, challenge.FromDeviceId);
            Assert.False(string.IsNullOrEmpty(challenge.Nonce));

            // 2. Unauthenticated session_offer must be rejected
            await SendAsync(ws, new SignalingEnvelope
            {
                Type = "session_offer",
                FromDeviceId = clientIdentity.DeviceId,
                SessionId = "s1",
                SealedPayloadBase64Url = "invalid",
                TimestampUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
            });
            var authErr = await RecvAsync(ws);
            Assert.Equal("auth_error", authErr.Type);
            Assert.False(coordinator.HasActiveSession);

            // 3. Valid pair_request succeeds via LAN WebSocket
            long now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            string signedPairStr = $"pair-req|{hostIdentity.DeviceId}|{clientIdentity.DeviceId}|" +
                $"{DeviceIdentity.ToBase64Url(clientIdentity.X25519PublicKey)}|{qrOffer.PairingSecretBase64Url}|{now}";
            string pairSig = DeviceIdentity.ToBase64Url(clientIdentity.Sign(Encoding.UTF8.GetBytes(signedPairStr)));

            await SendAsync(ws, new SignalingEnvelope
            {
                Type = "pair_request",
                FromDeviceId = clientIdentity.DeviceId,
                ToDeviceId = hostIdentity.DeviceId,
                PlainPayloadJson = JsonSerializer.Serialize(new
                {
                    clientName = "Pixel Test",
                    platform = "android",
                    ed25519Pub = DeviceIdentity.ToBase64Url(clientIdentity.Ed25519PublicKey),
                    x25519Pub = DeviceIdentity.ToBase64Url(clientIdentity.X25519PublicKey),
                    pairingSecret = qrOffer.PairingSecretBase64Url,
                    signature = pairSig,
                    timestamp = now
                }),
                TimestampUnix = now
            });

            var pairApproved = await RecvAsync(ws);
            Assert.Equal("pair_approved", pairApproved.Type);
            Assert.NotNull(trustStore.FindActiveDevice(clientIdentity.DeviceId));

            // 4. Authenticate paired socket using challenge nonce -> auth_ok
            long authTs = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            string authSig = DeviceIdentity.ToBase64Url(clientIdentity.Sign(
                Encoding.UTF8.GetBytes($"auth|{clientIdentity.DeviceId}|{challenge.Nonce}|{authTs}")));

            await SendAsync(ws, new SignalingEnvelope
            {
                Type = "auth_response",
                FromDeviceId = clientIdentity.DeviceId,
                Nonce = challenge.Nonce,
                SignatureBase64Url = authSig,
                TimestampUnix = authTs
            });

            var authOk = await RecvAsync(ws);
            Assert.Equal("auth_ok", authOk.Type);
            Assert.True(coordinator.LanSignaling.HasConnectedDevice(clientIdentity.DeviceId));
        }
        finally
        {
            try { Directory.Delete(tempDir, recursive: true); } catch { }
        }
    }
}
