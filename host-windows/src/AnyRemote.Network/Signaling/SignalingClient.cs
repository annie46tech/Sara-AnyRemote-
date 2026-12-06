using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using AnyRemote.Core.Diagnostics;
using AnyRemote.Core.Identity;

namespace AnyRemote.Network.Signaling;

public enum SignalingConnectionState
{
    Disconnected,
    Connecting,
    Authenticating,
    Connected
}

/// <summary>
/// Outbound-only WebSocket signaling client. Signs registration challenges with the host's
/// Ed25519 private key and automatically reconnects with jittered exponential backoff.
/// Never listens on any public inbound port.
/// </summary>
public sealed class SignalingClient : IAsyncDisposable
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private readonly DeviceIdentity _identity;
    private readonly string _deviceName;
    private readonly SemaphoreSlim _sendLock = new(1, 1);

    private ClientWebSocket? _ws;
    private CancellationTokenSource? _cts;
    private Task? _runTask;
    private string _serverUrl = string.Empty;
    private SignalingConnectionState _state = SignalingConnectionState.Disconnected;

    public SignalingConnectionState State => _state;
    public event Action<SignalingConnectionState>? StateChanged;
    public event Action<SignalingEnvelope>? EnvelopeReceived;
    public event Action<string>? ErrorOccurred;

    public SignalingClient(DeviceIdentity identity, string deviceName)
    {
        _identity = identity;
        _deviceName = deviceName;
    }

    public void Start(string serverUrl)
    {
        StopAsync().GetAwaiter().GetResult();
        _serverUrl = serverUrl;
        _cts = new CancellationTokenSource();
        _runTask = Task.Run(() => RunLoopAsync(_cts.Token));
    }

    public async Task SendAsync(SignalingEnvelope envelope, CancellationToken ct = default)
    {
        var ws = _ws;
        if (ws is null || ws.State != WebSocketState.Open)
            throw new InvalidOperationException("Signaling WebSocket is not connected.");

        string json = JsonSerializer.Serialize(envelope, JsonOpts);
        byte[] bytes = Encoding.UTF8.GetBytes(json);

        await _sendLock.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            await ws.SendAsync(bytes, WebSocketMessageType.Text, endOfMessage: true, ct).ConfigureAwait(false);
        }
        finally
        {
            _sendLock.Release();
        }
    }

    private async Task RunLoopAsync(CancellationToken ct)
    {
        int backoffMs = 1_000;

        while (!ct.IsCancellationRequested)
        {
            try
            {
                SetState(SignalingConnectionState.Connecting);
                _ws = new ClientWebSocket();
                _ws.Options.KeepAliveInterval = TimeSpan.FromSeconds(20);

                await _ws.ConnectAsync(new Uri(_serverUrl), ct).ConfigureAwait(false);
                SetState(SignalingConnectionState.Authenticating);

                // Announce host device presence
                await SendAsync(new SignalingEnvelope
                {
                    Type = "register",
                    FromDeviceId = _identity.DeviceId,
                    PlainPayloadJson = JsonSerializer.Serialize(new
                    {
                        deviceId = _identity.DeviceId,
                        deviceName = _deviceName,
                        platform = "windows",
                        ed25519Pub = DeviceIdentity.ToBase64Url(_identity.Ed25519PublicKey),
                        x25519Pub = DeviceIdentity.ToBase64Url(_identity.X25519PublicKey)
                    }),
                    TimestampUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
                }, ct).ConfigureAwait(false);

                backoffMs = 1_000;
                await ReceiveLoopAsync(_ws, ct).ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                DiagnosticsLogger.Warning(DiagnosticsCategory.Connection, $"Signaling connection error: {ex.Message}");
                ErrorOccurred?.Invoke(ex.Message);
            }
            finally
            {
                SetState(SignalingConnectionState.Disconnected);
                _ws?.Dispose();
                _ws = null;
            }

            if (ct.IsCancellationRequested) break;

            int jitter = Random.Shared.Next(0, 500);
            try { await Task.Delay(backoffMs + jitter, ct).ConfigureAwait(false); }
            catch (OperationCanceledException) { break; }
            backoffMs = Math.Min(30_000, backoffMs * 2);
        }
    }

    private async Task ReceiveLoopAsync(ClientWebSocket ws, CancellationToken ct)
    {
        byte[] buffer = new byte[64 * 1024];
        using var ms = new MemoryStream();

        while (ws.State == WebSocketState.Open && !ct.IsCancellationRequested)
        {
            ms.SetLength(0);
            WebSocketReceiveResult result;
            do
            {
                result = await ws.ReceiveAsync(buffer, ct).ConfigureAwait(false);
                if (result.MessageType == WebSocketMessageType.Close)
                    return;
                ms.Write(buffer, 0, result.Count);
            }
            while (!result.EndOfMessage);

            string json = Encoding.UTF8.GetString(ms.GetBuffer(), 0, (int)ms.Length);
            var env = JsonSerializer.Deserialize<SignalingEnvelope>(json, JsonOpts);
            if (env is null) continue;

            if (env.Type == "auth_challenge" && !string.IsNullOrEmpty(env.Nonce))
            {
                long ts = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
                byte[] msg = Encoding.UTF8.GetBytes($"auth|{_identity.DeviceId}|{env.Nonce}|{ts}");
                string sig = DeviceIdentity.ToBase64Url(_identity.Sign(msg));

                await SendAsync(new SignalingEnvelope
                {
                    Type = "auth_response",
                    FromDeviceId = _identity.DeviceId,
                    Nonce = env.Nonce,
                    SignatureBase64Url = sig,
                    TimestampUnix = ts
                }, ct).ConfigureAwait(false);
                continue;
            }

            if (env.Type == "auth_ok")
            {
                SetState(SignalingConnectionState.Connected);
                continue;
            }

            if (env.Type == "error")
            {
                DiagnosticsLogger.Warning(DiagnosticsCategory.Connection, $"Signaling server error: {env.PlainPayloadJson}");
                ErrorOccurred?.Invoke(env.PlainPayloadJson ?? "Signaling server error");
                continue;
            }

            EnvelopeReceived?.Invoke(env);
        }
    }

    private void SetState(SignalingConnectionState next)
    {
        if (_state == next) return;
        _state = next;
        StateChanged?.Invoke(next);
    }

    public async Task StopAsync()
    {
        if (_cts is null) return;
        _cts.Cancel();
        if (_ws is { State: WebSocketState.Open })
        {
            try { await _ws.CloseAsync(WebSocketCloseStatus.NormalClosure, "shutdown", CancellationToken.None).ConfigureAwait(false); }
            catch { }
        }
        if (_runTask is not null)
        {
            try { await _runTask.ConfigureAwait(false); }
            catch { }
        }
        _cts.Dispose();
        _cts = null;
        _runTask = null;
    }

    public async ValueTask DisposeAsync()
    {
        await StopAsync().ConfigureAwait(false);
        _sendLock.Dispose();
    }
}
