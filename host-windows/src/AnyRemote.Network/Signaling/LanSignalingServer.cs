using System.Collections.Concurrent;
using System.Net;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using AnyRemote.Core.Diagnostics;
using AnyRemote.Core.Identity;
using AnyRemote.Core.Security;
using AnyRemote.Network.Discovery;

namespace AnyRemote.Network.Signaling;

/// <summary>
/// LAN-only authenticated WebSocket signaling broker so a mobile client on the same Wi-Fi
/// can perform pairing and WebRTC SDP/ICE exchange directly with the Windows Host without
/// requiring a public cloud relay server or exposing unauthenticated desktop control ports.
/// </summary>
public sealed class LanSignalingServer : IAsyncDisposable
{
    public const int DefaultPort = 47832;
    private const int MaxHttpHeaderBytes = 8192;
    private const int MaxWsMessageBytes = 1024 * 1024;
    private const string WebSocketGuid = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

    private static readonly JsonSerializerOptions JsonOpts = new() { PropertyNameCaseInsensitive = true };

    private sealed class ClientConnection
    {
        public required WebSocket Socket { get; init; }
        public required string ChallengeNonce { get; init; }
        public SemaphoreSlim SendLock { get; } = new(1, 1);
        public string? PendingPairClientId { get; set; }
        public string? AuthenticatedDeviceId { get; set; }
    }

    private readonly DeviceIdentity _hostIdentity;
    private readonly string _deviceName;
    private readonly DpapiTrustStore _trustStore;
    private readonly ReplayProtector _replayProtector;
    private readonly int _requestedPort;

    private readonly ConcurrentDictionary<string, ClientConnection> _authenticatedSockets = new(StringComparer.OrdinalIgnoreCase);
    private readonly ConcurrentDictionary<string, ClientConnection> _pendingPairSockets = new(StringComparer.OrdinalIgnoreCase);

    private TcpListener? _listener;
    private CancellationTokenSource? _cts;
    private Task? _acceptTask;

    public int Port { get; private set; }
    public bool IsListening { get; private set; }

    public string? LocalWsUrl
    {
        get
        {
            if (!IsListening || Port <= 0) return null;
            IPAddress? ip = MdnsAdvertiser.GetPrimaryLanIpv4();
            return ip is null ? null : $"ws://{ip}:{Port}/ws";
        }
    }

    public event Func<SignalingEnvelope, Task>? EnvelopeReceived;

    public LanSignalingServer(
        DeviceIdentity hostIdentity,
        string deviceName,
        DpapiTrustStore trustStore,
        ReplayProtector replayProtector,
        int port = DefaultPort)
    {
        _hostIdentity = hostIdentity;
        _deviceName = deviceName;
        _trustStore = trustStore;
        _replayProtector = replayProtector;
        _requestedPort = port;
    }

    public void Start()
    {
        if (_cts is not null) return;
        _cts = new CancellationTokenSource();

        try
        {
            _listener = new TcpListener(IPAddress.Any, _requestedPort);
            _listener.Start();
            Port = ((IPEndPoint)_listener.LocalEndpoint).Port;
            IsListening = true;
            _acceptTask = Task.Run(() => AcceptLoopAsync(_cts.Token));
            DiagnosticsLogger.Info(DiagnosticsCategory.Connection, $"LAN signaling WebSocket server listening on port {Port}.");
        }
        catch (Exception ex)
        {
            IsListening = false;
            DiagnosticsLogger.Warning(DiagnosticsCategory.Connection, $"Failed to bind LAN signaling server on port {_requestedPort}: {ex.Message}");
        }
    }

    public bool HasConnectedDevice(string deviceId)
        => _authenticatedSockets.TryGetValue(deviceId, out var c) && c.Socket.State == WebSocketState.Open;

    public async Task<bool> TrySendToDeviceAsync(string deviceId, SignalingEnvelope envelope, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(deviceId))
            return false;

        ClientConnection? conn = null;
        if (_authenticatedSockets.TryGetValue(deviceId, out var authConn) && authConn.Socket.State == WebSocketState.Open)
        {
            conn = authConn;
        }
        else if (envelope.Type is "pair_approved" or "pair_rejected" &&
                 _pendingPairSockets.TryGetValue(deviceId, out var pendingConn) &&
                 pendingConn.Socket.State == WebSocketState.Open)
        {
            conn = pendingConn;
        }

        if (conn is null)
            return false;

        try
        {
            await SendOnConnectionAsync(conn, envelope, ct).ConfigureAwait(false);
            if (envelope.Type == "pair_rejected")
            {
                _pendingPairSockets.TryRemove(new KeyValuePair<string, ClientConnection>(deviceId, conn));
            }
            return true;
        }
        catch (Exception ex)
        {
            DiagnosticsLogger.Warning(DiagnosticsCategory.Connection, $"Failed sending LAN envelope '{envelope.Type}' to {deviceId}: {ex.Message}");
            return false;
        }
    }

    public async Task DisconnectDeviceAsync(string deviceId)
    {
        if (_authenticatedSockets.TryRemove(deviceId, out var conn))
        {
            try
            {
                if (conn.Socket.State == WebSocketState.Open)
                {
                    await conn.Socket.CloseAsync(WebSocketCloseStatus.PolicyViolation, "Revoked", CancellationToken.None).ConfigureAwait(false);
                }
            }
            catch { }
        }
    }

    private async Task AcceptLoopAsync(CancellationToken ct)
    {
        if (_listener is null) return;

        while (!ct.IsCancellationRequested)
        {
            try
            {
                TcpClient client = await _listener.AcceptTcpClientAsync(ct).ConfigureAwait(false);
                _ = Task.Run(() => HandleTcpClientAsync(client, ct), ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                break;
            }
            catch (ObjectDisposedException)
            {
                break;
            }
            catch (Exception ex)
            {
                DiagnosticsLogger.Warning(DiagnosticsCategory.Connection, $"LAN signaling accept error: {ex.Message}");
            }
        }
    }

    private async Task HandleTcpClientAsync(TcpClient tcp, CancellationToken ct)
    {
        using (tcp)
        {
            tcp.NoDelay = true;
            using NetworkStream stream = tcp.GetStream();

            string? wsKey = await TryPerformWebSocketHandshakeAsync(stream, ct).ConfigureAwait(false);
            if (wsKey is null)
                return;

            using WebSocket ws = WebSocket.CreateFromStream(stream, isServer: true, subProtocol: null, keepAliveInterval: TimeSpan.FromSeconds(20));
            string nonce = DeviceIdentity.ToBase64Url(RandomNumberGenerator.GetBytes(32));
            var conn = new ClientConnection
            {
                Socket = ws,
                ChallengeNonce = nonce
            };

            try
            {
                await SendOnConnectionAsync(conn, new SignalingEnvelope
                {
                    Type = "auth_challenge",
                    FromDeviceId = _hostIdentity.DeviceId,
                    Nonce = nonce,
                    PlainPayloadJson = JsonSerializer.Serialize(new
                    {
                        hostId = _hostIdentity.DeviceId,
                        hostName = _deviceName,
                        ed25519Pub = DeviceIdentity.ToBase64Url(_hostIdentity.Ed25519PublicKey),
                        x25519Pub = DeviceIdentity.ToBase64Url(_hostIdentity.X25519PublicKey)
                    }),
                    TimestampUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
                }, ct).ConfigureAwait(false);

                await ReceiveLoopAsync(conn, ct).ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
            }
            catch (WebSocketException)
            {
            }
            catch (Exception ex)
            {
                DiagnosticsLogger.Warning(DiagnosticsCategory.Connection, $"LAN signaling client loop ended with error: {ex.Message}");
            }
            finally
            {
                if (conn.AuthenticatedDeviceId is not null)
                    _authenticatedSockets.TryRemove(new KeyValuePair<string, ClientConnection>(conn.AuthenticatedDeviceId, conn));
                if (conn.PendingPairClientId is not null)
                    _pendingPairSockets.TryRemove(new KeyValuePair<string, ClientConnection>(conn.PendingPairClientId, conn));
            }
        }
    }

    private static async Task<string?> TryPerformWebSocketHandshakeAsync(NetworkStream stream, CancellationToken ct)
    {
        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(10));

        byte[] headerBuf = new byte[MaxHttpHeaderBytes];
        int totalRead = 0;
        int headerEnd = -1;

        while (totalRead < headerBuf.Length)
        {
            int n = await stream.ReadAsync(headerBuf.AsMemory(totalRead), timeoutCts.Token).ConfigureAwait(false);
            if (n <= 0) return null;
            totalRead += n;

            headerEnd = IndexOfHeaderTerminator(headerBuf.AsSpan(0, totalRead));
            if (headerEnd >= 0) break;
        }

        if (headerEnd < 0)
        {
            await WriteHttpErrorAsync(stream, "431 Request Header Fields Too Large", timeoutCts.Token).ConfigureAwait(false);
            return null;
        }

        string headerText = Encoding.ASCII.GetString(headerBuf, 0, headerEnd);
        string[] lines = headerText.Split("\r\n", StringSplitOptions.RemoveEmptyEntries);
        if (lines.Length == 0)
            return null;

        string[] requestLine = lines[0].Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (requestLine.Length < 2 || !string.Equals(requestLine[0], "GET", StringComparison.OrdinalIgnoreCase))
        {
            await WriteHttpErrorAsync(stream, "405 Method Not Allowed", timeoutCts.Token).ConfigureAwait(false);
            return null;
        }

        string rawPath = requestLine[1];
        string pathOnly = rawPath.Split('?', 2)[0];
        if (!string.Equals(pathOnly, "/ws", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(pathOnly, "/", StringComparison.Ordinal))
        {
            await WriteHttpErrorAsync(stream, "404 Not Found", timeoutCts.Token).ConfigureAwait(false);
            return null;
        }

        var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        for (int i = 1; i < lines.Length; i++)
        {
            int colon = lines[i].IndexOf(':');
            if (colon <= 0) continue;
            string name = lines[i][..colon].Trim();
            string val = lines[i][(colon + 1)..].Trim();
            headers[name] = val;
        }

        if (!headers.TryGetValue("Upgrade", out string? upgrade) ||
            !upgrade.Contains("websocket", StringComparison.OrdinalIgnoreCase) ||
            !headers.TryGetValue("Sec-WebSocket-Key", out string? wsKey) ||
            string.IsNullOrWhiteSpace(wsKey))
        {
            await WriteHttpErrorAsync(stream, "400 Bad Request", timeoutCts.Token).ConfigureAwait(false);
            return null;
        }

        byte[] acceptHash = SHA1.HashData(Encoding.ASCII.GetBytes(wsKey.Trim() + WebSocketGuid));
        string acceptKey = Convert.ToBase64String(acceptHash);
        string response =
            "HTTP/1.1 101 Switching Protocols\r\n" +
            "Upgrade: websocket\r\n" +
            "Connection: Upgrade\r\n" +
            $"Sec-WebSocket-Accept: {acceptKey}\r\n\r\n";

        byte[] respBytes = Encoding.ASCII.GetBytes(response);
        await stream.WriteAsync(respBytes, timeoutCts.Token).ConfigureAwait(false);
        await stream.FlushAsync(timeoutCts.Token).ConfigureAwait(false);
        return wsKey;
    }

    private static int IndexOfHeaderTerminator(ReadOnlySpan<byte> buf)
    {
        for (int i = 0; i <= buf.Length - 4; i++)
        {
            if (buf[i] == (byte)'\r' && buf[i + 1] == (byte)'\n' &&
                buf[i + 2] == (byte)'\r' && buf[i + 3] == (byte)'\n')
                return i;
        }
        return -1;
    }

    private static async Task WriteHttpErrorAsync(NetworkStream stream, string status, CancellationToken ct)
    {
        byte[] bytes = Encoding.ASCII.GetBytes($"HTTP/1.1 {status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
        try
        {
            await stream.WriteAsync(bytes, ct).ConfigureAwait(false);
            await stream.FlushAsync(ct).ConfigureAwait(false);
        }
        catch { }
    }

    private async Task ReceiveLoopAsync(ClientConnection conn, CancellationToken ct)
    {
        byte[] buffer = new byte[64 * 1024];
        using var ms = new MemoryStream();

        while (conn.Socket.State == WebSocketState.Open && !ct.IsCancellationRequested)
        {
            ms.SetLength(0);
            WebSocketReceiveResult result;
            do
            {
                result = await conn.Socket.ReceiveAsync(buffer, ct).ConfigureAwait(false);
                if (result.MessageType == WebSocketMessageType.Close)
                {
                    if (conn.Socket.State == WebSocketState.CloseReceived)
                        await conn.Socket.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, "Closing", CancellationToken.None).ConfigureAwait(false);
                    return;
                }

                if (ms.Length + result.Count > MaxWsMessageBytes)
                {
                    await conn.Socket.CloseAsync(WebSocketCloseStatus.MessageTooBig, "Payload too large", CancellationToken.None).ConfigureAwait(false);
                    return;
                }
                ms.Write(buffer, 0, result.Count);
            }
            while (!result.EndOfMessage);

            if (result.MessageType != WebSocketMessageType.Text || ms.Length == 0)
                continue;

            SignalingEnvelope? env;
            try
            {
                string json = Encoding.UTF8.GetString(ms.GetBuffer(), 0, (int)ms.Length);
                env = JsonSerializer.Deserialize<SignalingEnvelope>(json, JsonOpts);
            }
            catch
            {
                continue;
            }

            if (env is null) continue;

            if (env.Type == "ping")
            {
                await SendOnConnectionAsync(conn, new SignalingEnvelope
                {
                    Type = "pong",
                    FromDeviceId = _hostIdentity.DeviceId,
                    TimestampUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
                }, ct).ConfigureAwait(false);
                continue;
            }

            if (env.Type == "register")
            {
                continue;
            }

            if (env.Type == "auth_response")
            {
                bool ok = await HandleAuthResponseAsync(conn, env, ct).ConfigureAwait(false);
                if (!ok)
                {
                    await conn.Socket.CloseAsync(WebSocketCloseStatus.PolicyViolation, "Auth failed", CancellationToken.None).ConfigureAwait(false);
                    return;
                }
                continue;
            }

            if (env.Type == "pair_request")
            {
                if (string.IsNullOrWhiteSpace(env.FromDeviceId))
                    continue;

                conn.PendingPairClientId = env.FromDeviceId;
                _pendingPairSockets[env.FromDeviceId] = conn;
                if (EnvelopeReceived is not null)
                    await EnvelopeReceived.Invoke(env).ConfigureAwait(false);
                continue;
            }

            // All session control envelopes strictly require an authenticated Ed25519 socket
            if (conn.AuthenticatedDeviceId is null ||
                !string.Equals(env.FromDeviceId, conn.AuthenticatedDeviceId, StringComparison.OrdinalIgnoreCase))
            {
                DiagnosticsLogger.Warning(DiagnosticsCategory.Security, $"Rejected unauthenticated LAN signaling message '{env.Type}' from '{env.FromDeviceId}'.");
                await SendOnConnectionAsync(conn, new SignalingEnvelope
                {
                    Type = "auth_error",
                    FromDeviceId = _hostIdentity.DeviceId,
                    PlainPayloadJson = "{\"reason\":\"Client not authenticated\"}",
                    TimestampUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
                }, ct).ConfigureAwait(false);
                continue;
            }

            if (EnvelopeReceived is not null)
                await EnvelopeReceived.Invoke(env).ConfigureAwait(false);
        }
    }

    private async Task<bool> HandleAuthResponseAsync(ClientConnection conn, SignalingEnvelope env, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(env.FromDeviceId) ||
            string.IsNullOrWhiteSpace(env.SignatureBase64Url) ||
            !string.Equals(env.Nonce, conn.ChallengeNonce, StringComparison.Ordinal))
        {
            await SendAuthErrorAsync(conn, "Invalid auth response", ct).ConfigureAwait(false);
            return false;
        }

        long now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        if (Math.Abs(now - env.TimestampUnix) > 300 ||
            !_replayProtector.TryAccept(env.FromDeviceId, env.SignatureBase64Url, env.TimestampUnix))
        {
            await SendAuthErrorAsync(conn, "Stale or replayed auth response", ct).ConfigureAwait(false);
            return false;
        }

        var peer = _trustStore.FindActiveDevice(env.FromDeviceId);
        if (peer is null)
        {
            await SendAuthErrorAsync(conn, "Device is not trusted or was revoked", ct).ConfigureAwait(false);
            return false;
        }

        byte[] signedMsg = Encoding.UTF8.GetBytes($"auth|{peer.DeviceId}|{conn.ChallengeNonce}|{env.TimestampUnix}");
        byte[] sigBytes;
        try
        {
            sigBytes = DeviceIdentity.FromBase64Url(env.SignatureBase64Url);
        }
        catch
        {
            await SendAuthErrorAsync(conn, "Malformed signature", ct).ConfigureAwait(false);
            return false;
        }

        if (!DeviceIdentity.Verify(peer.GetEd25519PublicKey(), signedMsg, sigBytes))
        {
            await SendAuthErrorAsync(conn, "Signature verification failed", ct).ConfigureAwait(false);
            return false;
        }

        conn.AuthenticatedDeviceId = peer.DeviceId;
        _authenticatedSockets[peer.DeviceId] = conn;
        _pendingPairSockets.TryRemove(peer.DeviceId, out _);

        await SendOnConnectionAsync(conn, new SignalingEnvelope
        {
            Type = "auth_ok",
            FromDeviceId = _hostIdentity.DeviceId,
            ToDeviceId = peer.DeviceId,
            TimestampUnix = now
        }, ct).ConfigureAwait(false);

        DiagnosticsLogger.Info(DiagnosticsCategory.Security, $"Authenticated LAN WebSocket client {peer.DeviceName} ({peer.DeviceId}).");
        return true;
    }

    private Task SendAuthErrorAsync(ClientConnection conn, string reason, CancellationToken ct)
        => SendOnConnectionAsync(conn, new SignalingEnvelope
        {
            Type = "auth_error",
            FromDeviceId = _hostIdentity.DeviceId,
            PlainPayloadJson = JsonSerializer.Serialize(new { reason }),
            TimestampUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
        }, ct);

    private static async Task SendOnConnectionAsync(ClientConnection conn, SignalingEnvelope env, CancellationToken ct)
    {
        if (conn.Socket.State != WebSocketState.Open) return;
        string json = JsonSerializer.Serialize(env, JsonOpts);
        byte[] bytes = Encoding.UTF8.GetBytes(json);

        await conn.SendLock.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            if (conn.Socket.State == WebSocketState.Open)
                await conn.Socket.SendAsync(bytes, WebSocketMessageType.Text, endOfMessage: true, ct).ConfigureAwait(false);
        }
        finally
        {
            conn.SendLock.Release();
        }
    }

    public async ValueTask DisposeAsync()
    {
        if (_cts is not null)
        {
            _cts.Cancel();
            try { _listener?.Stop(); } catch { }
            IsListening = false;

            foreach (var conn in _authenticatedSockets.Values)
            {
                try { conn.Socket.Abort(); } catch { }
            }
            foreach (var conn in _pendingPairSockets.Values)
            {
                try { conn.Socket.Abort(); } catch { }
            }
            _authenticatedSockets.Clear();
            _pendingPairSockets.Clear();

            if (_acceptTask is not null)
            {
                try { await _acceptTask.ConfigureAwait(false); } catch { }
            }

            _cts.Dispose();
            _cts = null;
        }
    }
}
