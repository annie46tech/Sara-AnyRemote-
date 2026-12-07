using System.Net;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using AnyRemote.Core.Config;
using AnyRemote.Core.Identity;
using AnyRemote.Network.Signaling;
using Xunit;

namespace AnyRemote.Tests;

public sealed class SignalingServerCompatTests
{
    [Fact]
    public void CanonicalDeviceIdDerivation_MatchesCrossPlatformVector()
    {
        // Deterministic 32-byte public key vector [0..31] verified across C#, Dart, and TypeScript
        byte[] pub = Enumerable.Range(0, 32).Select(i => (byte)i).ToArray();
        string pcId = DeviceIdentity.DeriveDeviceId(pub, "PC");
        string mobId = DeviceIdentity.DeriveDeviceId(pub, "MOB");

        // Verified bit-for-bit across Node.js identity.ts and Dart base_codecs.dart
        Assert.Equal("PC-CC6W-TAB6", pcId);
        Assert.Equal("MOB-CC6W-TAB6", mobId);
    }

    [Fact]
    public void HostSettings_ResolveEffectiveSignalingUrl_EnforcesEnvironmentTlsPolicy()
    {
        var lan = new HostSettings
        {
            ConnectivityMode = ConnectivityEnvironment.LanOnly,
            SignalingServerUrl = "wss://signal.example.com/ws"
        };
        Assert.Null(lan.ResolveEffectiveSignalingUrl());

        var localDev = new HostSettings
        {
            ConnectivityMode = ConnectivityEnvironment.LocalDev,
            SignalingServerUrl = "ws://127.0.0.1:8787/ws"
        };
        Assert.Equal("ws://127.0.0.1:8787/ws", localDev.ResolveEffectiveSignalingUrl());

        var localLan = new HostSettings
        {
            ConnectivityMode = ConnectivityEnvironment.LocalDev,
            SignalingServerUrl = "ws://192.168.1.35:8787/ws"
        };
        Assert.Equal("ws://192.168.1.35:8787/ws", localLan.ResolveEffectiveSignalingUrl());

        var insecurePublicInLocalDev = new HostSettings
        {
            ConnectivityMode = ConnectivityEnvironment.LocalDev,
            SignalingServerUrl = "ws://public.example.com/ws"
        };
        Assert.Throws<InvalidOperationException>(() => insecurePublicInLocalDev.ResolveEffectiveSignalingUrl());

        var insecureProd = new HostSettings
        {
            ConnectivityMode = ConnectivityEnvironment.Production,
            SignalingServerUrl = "ws://signal.example.com/ws"
        };
        Assert.Throws<InvalidOperationException>(() => insecureProd.ResolveEffectiveSignalingUrl());

        var secureProd = new HostSettings
        {
            ConnectivityMode = ConnectivityEnvironment.Production,
            SignalingServerUrl = "wss://signal.example.com/ws"
        };
        Assert.Equal("wss://signal.example.com/ws", secureProd.ResolveEffectiveSignalingUrl());
    }

    [Fact]
    public async Task SignalingClient_CompletesSaraRegisterChallengeAuthOkAndEnvelopeRelay()
    {
        var hostIdentity = DeviceIdentity.Generate("PC");
        var clientIdentity = DeviceIdentity.Generate("MOB");

        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        int port = ((IPEndPoint)listener.LocalEndpoint).Port;

        var receivedFromClient = new TaskCompletionSource<SignalingEnvelope>(TaskCreationOptions.RunContinuationsAsynchronously);
        var serverDone = Task.Run(async () =>
        {
            using var tcp = await listener.AcceptTcpClientAsync();
            using var stream = tcp.GetStream();
            await AcceptWebSocketUpgradeAsync(stream);
            using var ws = WebSocket.CreateFromStream(stream, isServer: true, subProtocol: null, keepAliveInterval: TimeSpan.FromSeconds(15));

            var reg = await ReceiveEnvelopeAsync(ws);
            Assert.Equal("register", reg.Type);
            Assert.Equal(hostIdentity.DeviceId, reg.FromDeviceId);

            string nonce = "test-nonce-compat-123";
            await SendEnvelopeAsync(ws, new SignalingEnvelope
            {
                Type = "auth_challenge",
                Nonce = nonce,
                TimestampUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
            });

            var authResp = await ReceiveEnvelopeAsync(ws);
            Assert.Equal("auth_response", authResp.Type);
            Assert.Equal(nonce, authResp.Nonce);
            byte[] expectedMsg = Encoding.UTF8.GetBytes($"auth|{hostIdentity.DeviceId}|{nonce}|{authResp.TimestampUnix}");
            Assert.True(DeviceIdentity.Verify(hostIdentity.Ed25519PublicKey, expectedMsg, DeviceIdentity.FromBase64Url(authResp.SignatureBase64Url!)));

            await SendEnvelopeAsync(ws, new SignalingEnvelope
            {
                Type = "auth_ok",
                ToDeviceId = hostIdentity.DeviceId,
                TimestampUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
            });

            await SendEnvelopeAsync(ws, new SignalingEnvelope
            {
                Type = "session_offer",
                FromDeviceId = clientIdentity.DeviceId,
                ToDeviceId = hostIdentity.DeviceId,
                SessionId = "sara-compat-sess-1",
                SealedPayloadBase64Url = "opaque-sealed-sdp",
                IceServers = [],
                TimestampUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
            });

            var reply = await ReceiveEnvelopeAsync(ws);
            receivedFromClient.TrySetResult(reply);
            try { await ws.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, "done", CancellationToken.None); }
            catch { }
        });

        await using var sigClient = new SignalingClient(hostIdentity, "Sara-Win-Test");
        var connectedTcs = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var offerTcs = new TaskCompletionSource<SignalingEnvelope>(TaskCreationOptions.RunContinuationsAsynchronously);

        sigClient.StateChanged += s =>
        {
            if (s == SignalingConnectionState.Connected) connectedTcs.TrySetResult();
        };
        sigClient.EnvelopeReceived += env =>
        {
            if (env.Type == "session_offer") offerTcs.TrySetResult(env);
        };

        sigClient.Start($"ws://127.0.0.1:{port}/ws");

        await connectedTcs.Task.WaitAsync(TimeSpan.FromSeconds(5));
        var offer = await offerTcs.Task.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Equal("sara-compat-sess-1", offer.SessionId);
        Assert.Equal(clientIdentity.DeviceId, offer.FromDeviceId);

        await sigClient.SendAsync(new SignalingEnvelope
        {
            Type = "session_answer",
            FromDeviceId = hostIdentity.DeviceId,
            ToDeviceId = clientIdentity.DeviceId,
            SessionId = "sara-compat-sess-1",
            TimestampUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
        });

        var routedAnswer = await receivedFromClient.Task.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Equal("session_answer", routedAnswer.Type);
        Assert.Equal("sara-compat-sess-1", routedAnswer.SessionId);
        await sigClient.StopAsync();
        await serverDone.WaitAsync(TimeSpan.FromSeconds(5));
    }

    private static async Task AcceptWebSocketUpgradeAsync(NetworkStream stream)
    {
        byte[] buf = new byte[4096];
        int total = 0;
        while (total < buf.Length)
        {
            int n = await stream.ReadAsync(buf.AsMemory(total));
            if (n <= 0) throw new EndOfStreamException();
            total += n;
            if (Encoding.ASCII.GetString(buf, 0, total).Contains("\r\n\r\n", StringComparison.Ordinal))
                break;
        }
        string req = Encoding.ASCII.GetString(buf, 0, total);
        string keyLine = req.Split("\r\n").First(l => l.StartsWith("Sec-WebSocket-Key:", StringComparison.OrdinalIgnoreCase));
        string wsKey = keyLine.Split(':', 2)[1].Trim();
        byte[] hash = SHA1.HashData(Encoding.ASCII.GetBytes(wsKey + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"));
        string accept = Convert.ToBase64String(hash);
        string resp = $"HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {accept}\r\n\r\n";
        await stream.WriteAsync(Encoding.ASCII.GetBytes(resp));
    }

    private static async Task<SignalingEnvelope> ReceiveEnvelopeAsync(WebSocket ws)
    {
        byte[] buf = new byte[8192];
        var res = await ws.ReceiveAsync(buf, CancellationToken.None);
        string json = Encoding.UTF8.GetString(buf, 0, res.Count);
        return JsonSerializer.Deserialize<SignalingEnvelope>(json)!;
    }

    private static Task SendEnvelopeAsync(WebSocket ws, SignalingEnvelope env)
    {
        byte[] bytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(env));
        return ws.SendAsync(bytes, WebSocketMessageType.Text, true, CancellationToken.None);
    }
}
