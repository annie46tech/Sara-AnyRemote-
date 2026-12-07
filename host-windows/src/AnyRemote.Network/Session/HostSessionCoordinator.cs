using System.Text;
using System.Text.Json;
using AnyRemote.Core.Config;
using AnyRemote.Core.Diagnostics;
using AnyRemote.Core.Identity;
using AnyRemote.Core.Security;
using AnyRemote.Input;
using AnyRemote.Network.Discovery;
using AnyRemote.Network.Signaling;

namespace AnyRemote.Network.Session;

/// <summary>
/// Top-level coordinator running in the Windows Host application:
/// manages identity, pairing approvals, signaling, mDNS, and active remote sessions.
/// </summary>
public sealed class HostSessionCoordinator : IAsyncDisposable
{
    private readonly DpapiTrustStore _trustStore;
    private readonly PairingManager _pairingManager;
    private readonly HostSettings _settings;
    private readonly IInputInjector _inputInjector;
    private readonly SignalingClient _signaling;
    private readonly LanSignalingServer _lanServer;
    private readonly MdnsAdvertiser _mdns;
    private readonly ReplayProtector _replayProtector = new();
    private readonly Lock _sessionGate = new();

    private RemoteDesktopSession? _activeSession;

    public string HostDeviceId => _trustStore.HostIdentity.DeviceId;
    public DpapiTrustStore TrustStore => _trustStore;
    public PairingManager PairingManager => _pairingManager;
    public HostSettings Settings => _settings;
    public LanSignalingServer LanSignaling => _lanServer;
    public SignalingConnectionState SignalingState => _signaling.State;
    public bool HasActiveSession => _activeSession is not null;

    public event Action<SignalingConnectionState>? SignalingStateChanged;
    public event Action<ActiveSessionInfo?>? ActiveSessionChanged;
    public event Func<PendingPairingApproval, Task<bool>>? PairingApprovalRequested;
    public event Func<TrustedDevice, Task<bool>>? SessionApprovalRequested;
    public event Action<string, string>? ClipboardReceived;

    public HostSessionCoordinator(
        DpapiTrustStore trustStore,
        HostSettings settings,
        IInputInjector? inputInjector = null,
        int lanSignalingPort = LanSignalingServer.DefaultPort)
    {
        _trustStore = trustStore;
        _settings = settings;
        _pairingManager = new PairingManager(trustStore);
        _inputInjector = inputInjector ?? new Win32InputInjector();
        _signaling = new SignalingClient(_trustStore.HostIdentity, settings.DeviceName);
        _lanServer = new LanSignalingServer(_trustStore.HostIdentity, settings.DeviceName, _trustStore, _replayProtector, lanSignalingPort);
        _mdns = new MdnsAdvertiser(_trustStore.HostIdentity.DeviceId, settings.DeviceName, lanSignalingPort);

        _signaling.StateChanged += s => SignalingStateChanged?.Invoke(s);
        _signaling.EnvelopeReceived += env => _ = HandleSignalingEnvelopeAsync(env);
        _lanServer.EnvelopeReceived += HandleSignalingEnvelopeAsync;
    }

    public void Start()
    {
        _lanServer.Start();
        if (_lanServer.IsListening)
            _mdns.SetLanSignalingPort(_lanServer.Port);

        _mdns.Start();
        try
        {
            string? effectiveUrl = _settings.ResolveEffectiveSignalingUrl();
            if (!string.IsNullOrWhiteSpace(effectiveUrl))
            {
                _signaling.Start(effectiveUrl);
            }
        }
        catch (Exception ex)
        {
            DiagnosticsLogger.Error(DiagnosticsCategory.Security, "Blocked invalid outbound signaling endpoint.", ex);
        }
    }

    public string GetEffectiveSignalingUrl()
    {
        if (_signaling.State == SignalingConnectionState.Connected &&
            !string.IsNullOrWhiteSpace(_settings.SignalingServerUrl))
            return _settings.SignalingServerUrl;

        return _lanServer.LocalWsUrl ?? _settings.SignalingServerUrl;
    }

    public PairingOffer GenerateQrPairingOffer()
        => _pairingManager.CreatePairingOffer(_settings.DeviceName, GetEffectiveSignalingUrl());

    public void RequestActiveSessionKeyframe() => _activeSession?.RequestKeyframe();

    public void ApplyActiveQualitySettings()
        => _activeSession?.UpdateQualityLimits(
            _settings.MaxResolutionHeight,
            _settings.TargetFps,
            _settings.MaxBitrateKbps,
            _settings.AdaptiveQuality);

    public void ReleaseAllInputs() => _inputInjector.ReleaseAllInputs();

    public static bool ShouldPromptForSession(TrustedDevice peer, HostSettings settings)
        => peer.RequireApprovalPerSession || (!peer.AlwaysTrust && settings.RequireSessionConfirmation);

    public async Task ReconnectSignalingAsync()
    {
        await _signaling.StopAsync().ConfigureAwait(false);
        string? effectiveUrl = _settings.ResolveEffectiveSignalingUrl();
        if (!string.IsNullOrWhiteSpace(effectiveUrl))
        {
            _signaling.Start(effectiveUrl);
        }
        SignalingStateChanged?.Invoke(_signaling.State);
    }

    public async Task<bool> RevokeDeviceAsync(string deviceId)
    {
        bool revoked = _trustStore.RevokeDevice(deviceId);
        await _lanServer.DisconnectDeviceAsync(deviceId).ConfigureAwait(false);
        if (_activeSession is not null &&
            string.Equals(_activeSession.PeerDeviceId, deviceId, StringComparison.OrdinalIgnoreCase))
        {
            await TerminateActiveSessionAsync().ConfigureAwait(false);
        }

        if (_signaling.State == SignalingConnectionState.Connected)
        {
            try
            {
                await _signaling.SendAsync(new SignalingEnvelope
                {
                    Type = "revoke_peer",
                    FromDeviceId = HostDeviceId,
                    ToDeviceId = deviceId,
                    TimestampUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
                }).ConfigureAwait(false);
            }
            catch { }
        }
        return revoked;
    }

    public async Task TerminateActiveSessionAsync()
    {
        RemoteDesktopSession? session;
        lock (_sessionGate)
        {
            session = _activeSession;
            _activeSession = null;
        }

        if (session is not null)
        {
            await session.DisposeAsync().ConfigureAwait(false);
        }
        _inputInjector.ReleaseAllInputs();
        ActiveSessionChanged?.Invoke(null);
    }

    public async Task EmergencyDisconnectAllAsync()
    {
        _settings.RemoteAccessEnabled = false;
        _settings.Save();
        await TerminateActiveSessionAsync().ConfigureAwait(false);
    }

    private async Task HandleSignalingEnvelopeAsync(SignalingEnvelope env)
    {
        try
        {
            switch (env.Type)
            {
                case "pair_request":
                    await HandlePairRequestAsync(env).ConfigureAwait(false);
                    break;

                case "session_offer":
                    await HandleSessionOfferAsync(env).ConfigureAwait(false);
                    break;

                case "ice_candidate":
                    HandleRemoteIceCandidate(env);
                    break;

                case "ice_restart":
                    if (_activeSession is not null && !string.IsNullOrEmpty(env.SealedPayloadBase64Url))
                        await HandleIceRestartOfferAsync(env).ConfigureAwait(false);
                    else
                        _activeSession?.RequestIceRestart();
                    break;

                case "session_terminate":
                    if (_activeSession is not null &&
                        string.Equals(_activeSession.SessionId, env.SessionId, StringComparison.OrdinalIgnoreCase) &&
                        string.Equals(_activeSession.PeerDeviceId, env.FromDeviceId, StringComparison.OrdinalIgnoreCase))
                    {
                        DiagnosticsLogger.Info(DiagnosticsCategory.Connection, $"Peer {env.FromDeviceId} requested session termination for {env.SessionId}.");
                        await TerminateActiveSessionAsync().ConfigureAwait(false);
                    }
                    break;
            }
        }
        catch (Exception ex)
        {
            DiagnosticsLogger.Error(DiagnosticsCategory.Connection, $"Error handling signaling envelope '{env.Type}'", ex);
        }
    }

    private async Task HandlePairRequestAsync(SignalingEnvelope env)
    {
        if (string.IsNullOrEmpty(env.PlainPayloadJson) || string.IsNullOrEmpty(env.FromDeviceId))
            return;

        using var doc = JsonDocument.Parse(env.PlainPayloadJson);
        var root = doc.RootElement;
        var req = new PairingRequest
        {
            ClientId = env.FromDeviceId,
            ClientName = root.GetProperty("clientName").GetString() ?? "Mobile Device",
            Platform = root.GetProperty("platform").GetString() ?? "mobile",
            ClientEd25519PublicKey = DeviceIdentity.FromBase64Url(root.GetProperty("ed25519Pub").GetString()!),
            ClientX25519PublicKey = DeviceIdentity.FromBase64Url(root.GetProperty("x25519Pub").GetString()!),
            PairingSecretBase64Url = root.GetProperty("pairingSecret").GetString()!,
            Signature = DeviceIdentity.FromBase64Url(root.GetProperty("signature").GetString()!),
            TimestampUnix = root.GetProperty("timestamp").GetInt64()
        };

        PendingPairingApproval pending;
        try
        {
            pending = _pairingManager.ValidatePairingRequest(req);
        }
        catch (Exception ex)
        {
            DiagnosticsLogger.Warning(DiagnosticsCategory.Security, $"Pairing request validation failed for {req.ClientId}: {ex.Message}");
            await SendEnvelopeAsync(new SignalingEnvelope
            {
                Type = "pair_rejected",
                FromDeviceId = HostDeviceId,
                ToDeviceId = req.ClientId,
                PlainPayloadJson = JsonSerializer.Serialize(new { reason = ex.Message }),
                TimestampUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
            }).ConfigureAwait(false);
            return;
        }

        bool approved = PairingApprovalRequested is not null
            && await PairingApprovalRequested.Invoke(pending).ConfigureAwait(false);

        if (!approved)
        {
            _pairingManager.DenyPairing();
            await SendEnvelopeAsync(new SignalingEnvelope
            {
                Type = "pair_rejected",
                FromDeviceId = HostDeviceId,
                ToDeviceId = req.ClientId,
                PlainPayloadJson = JsonSerializer.Serialize(new { reason = "Declined on host PC" }),
                TimestampUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
            }).ConfigureAwait(false);
            return;
        }

        var trusted = _pairingManager.ApprovePairing(pending, allowClipboard: _settings.AllowClipboardSync);
        await SendEnvelopeAsync(new SignalingEnvelope
        {
            Type = "pair_approved",
            FromDeviceId = HostDeviceId,
            ToDeviceId = trusted.DeviceId,
            PlainPayloadJson = JsonSerializer.Serialize(new
            {
                hostId = HostDeviceId,
                hostName = _settings.DeviceName,
                sas = pending.ShortAuthString,
                ed25519Pub = DeviceIdentity.ToBase64Url(_trustStore.HostIdentity.Ed25519PublicKey),
                x25519Pub = DeviceIdentity.ToBase64Url(_trustStore.HostIdentity.X25519PublicKey)
            }),
            TimestampUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
        }).ConfigureAwait(false);
    }

    private async Task HandleSessionOfferAsync(SignalingEnvelope env)
    {
        if (!_settings.RemoteAccessEnabled || string.IsNullOrEmpty(env.FromDeviceId) || string.IsNullOrEmpty(env.SealedPayloadBase64Url))
            return;

        var peer = _trustStore.FindActiveDevice(env.FromDeviceId);
        if (peer is null)
            return; // Reject unpaired or revoked devices silently

        if (!_replayProtector.TryAccept(env.FromDeviceId, env.SignatureBase64Url ?? env.SessionId ?? Guid.NewGuid().ToString("N"), env.TimestampUnix))
        {
            DiagnosticsLogger.Warning(DiagnosticsCategory.Security, $"Rejected replayed or stale session_offer from {env.FromDeviceId}.");
            return;
        }

        // Verify outer Ed25519 signature over sealed envelope
        if (string.IsNullOrEmpty(env.SignatureBase64Url)) return;
        byte[] outerMsg = Encoding.UTF8.GetBytes($"offer|{env.SessionId}|{env.FromDeviceId}|{env.SealedPayloadBase64Url}|{env.TimestampUnix}");
        if (!DeviceIdentity.Verify(peer.GetEd25519PublicKey(), outerMsg, DeviceIdentity.FromBase64Url(env.SignatureBase64Url)))
        {
            DiagnosticsLogger.Warning(DiagnosticsCategory.Security, $"Rejected session_offer with invalid Ed25519 signature from {env.FromDeviceId}.");
            return;
        }

        if (ShouldPromptForSession(peer, _settings))
        {
            if (SessionApprovalRequested is not null)
            {
                bool ok = await SessionApprovalRequested.Invoke(peer).ConfigureAwait(false);
                if (!ok)
                {
                    await SendEnvelopeAsync(new SignalingEnvelope
                    {
                        Type = "session_rejected",
                        FromDeviceId = HostDeviceId,
                        ToDeviceId = peer.DeviceId,
                        SessionId = env.SessionId,
                        PlainPayloadJson = "{\"reason\":\"Session declined by host owner\"}",
                        TimestampUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds()
                    }).ConfigureAwait(false);
                    return;
                }
            }
        }

        byte[] plainBytes = _trustStore.HostIdentity.OpenEnvelope(
            peer.GetX25519PublicKey(),
            DeviceIdentity.FromBase64Url(env.SealedPayloadBase64Url),
            Encoding.UTF8.GetBytes(env.SessionId ?? string.Empty));

        var offer = JsonSerializer.Deserialize<SealedSdpPayload>(plainBytes)
            ?? throw new InvalidDataException("Invalid offer payload.");

        await TerminateActiveSessionAsync().ConfigureAwait(false);

        string sessionId = env.SessionId ?? Guid.NewGuid().ToString("N");
        var session = new RemoteDesktopSession(sessionId, peer, _trustStore.HostIdentity, _settings, _inputInjector);

        session.StatsUpdated += info => ActiveSessionChanged?.Invoke(info);
        session.ClipboardTextReceived += (devId, txt) => ClipboardReceived?.Invoke(devId, txt);
        session.SessionClosed += _ =>
        {
            lock (_sessionGate)
            {
                if (ReferenceEquals(_activeSession, session))
                    _activeSession = null;
            }
            ActiveSessionChanged?.Invoke(null);
        };
        session.IceCandidateReady += async candJson =>
        {
            byte[] sealedCand = _trustStore.HostIdentity.SealEnvelope(
                peer.GetX25519PublicKey(),
                Encoding.UTF8.GetBytes(candJson),
                Encoding.UTF8.GetBytes(sessionId));
            string sealedB64 = DeviceIdentity.ToBase64Url(sealedCand);
            long ts = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            byte[] sig = _trustStore.HostIdentity.Sign(Encoding.UTF8.GetBytes($"ice|{sessionId}|{HostDeviceId}|{sealedB64}|{ts}"));
            try
            {
                await SendEnvelopeAsync(new SignalingEnvelope
                {
                    Type = "ice_candidate",
                    FromDeviceId = HostDeviceId,
                    ToDeviceId = peer.DeviceId,
                    SessionId = sessionId,
                    SealedPayloadBase64Url = sealedB64,
                    SignatureBase64Url = DeviceIdentity.ToBase64Url(sig),
                    TimestampUnix = ts
                }).ConfigureAwait(false);
            }
            catch { }
        };

        lock (_sessionGate)
        {
            _activeSession = session;
        }

        var answer = await session.AcceptOfferAndCreateAnswerAsync(offer, env.IceServers).ConfigureAwait(false);
        _trustStore.UpdateLastSeen(peer.DeviceId);

        byte[] answerBytes = JsonSerializer.SerializeToUtf8Bytes(answer);
        string sealedAns = DeviceIdentity.ToBase64Url(_trustStore.HostIdentity.SealEnvelope(
            peer.GetX25519PublicKey(),
            answerBytes,
            Encoding.UTF8.GetBytes(sessionId)));

        long now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        byte[] ansSig = _trustStore.HostIdentity.Sign(Encoding.UTF8.GetBytes($"answer|{sessionId}|{HostDeviceId}|{sealedAns}|{now}"));

        await SendEnvelopeAsync(new SignalingEnvelope
        {
            Type = "session_answer",
            FromDeviceId = HostDeviceId,
            ToDeviceId = peer.DeviceId,
            SessionId = sessionId,
            SealedPayloadBase64Url = sealedAns,
            SignatureBase64Url = DeviceIdentity.ToBase64Url(ansSig),
            TimestampUnix = now
        }).ConfigureAwait(false);
    }

    private async Task HandleIceRestartOfferAsync(SignalingEnvelope env)
    {
        if (_activeSession is null || string.IsNullOrEmpty(env.FromDeviceId) || string.IsNullOrEmpty(env.SealedPayloadBase64Url))
            return;

        var peer = _trustStore.FindActiveDevice(env.FromDeviceId);
        if (peer is null || string.IsNullOrEmpty(env.SignatureBase64Url)) return;

        if (!_replayProtector.TryAccept(env.FromDeviceId, env.SignatureBase64Url, env.TimestampUnix))
            return;

        byte[] outerMsg = Encoding.UTF8.GetBytes($"ice_restart|{env.SessionId}|{env.FromDeviceId}|{env.SealedPayloadBase64Url}|{env.TimestampUnix}");
        if (!DeviceIdentity.Verify(peer.GetEd25519PublicKey(), outerMsg, DeviceIdentity.FromBase64Url(env.SignatureBase64Url)))
            return;

        byte[] plainBytes = _trustStore.HostIdentity.OpenEnvelope(
            peer.GetX25519PublicKey(),
            DeviceIdentity.FromBase64Url(env.SealedPayloadBase64Url),
            Encoding.UTF8.GetBytes(env.SessionId ?? string.Empty));
        var restartOffer = JsonSerializer.Deserialize<SealedSdpPayload>(plainBytes);
        if (restartOffer is null) return;

        var restartAnswer = await _activeSession.AcceptIceRestartOfferAsync(restartOffer).ConfigureAwait(false);
        string sealedAns = DeviceIdentity.ToBase64Url(_trustStore.HostIdentity.SealEnvelope(
            peer.GetX25519PublicKey(),
            JsonSerializer.SerializeToUtf8Bytes(restartAnswer),
            Encoding.UTF8.GetBytes(_activeSession.SessionId)));

        long now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        byte[] ansSig = _trustStore.HostIdentity.Sign(Encoding.UTF8.GetBytes($"answer|{_activeSession.SessionId}|{HostDeviceId}|{sealedAns}|{now}"));
        await SendEnvelopeAsync(new SignalingEnvelope
        {
            Type = "session_answer",
            FromDeviceId = HostDeviceId,
            ToDeviceId = peer.DeviceId,
            SessionId = _activeSession.SessionId,
            SealedPayloadBase64Url = sealedAns,
            SignatureBase64Url = DeviceIdentity.ToBase64Url(ansSig),
            TimestampUnix = now
        }).ConfigureAwait(false);
    }

    private void HandleRemoteIceCandidate(SignalingEnvelope env)
    {
        if (_activeSession is null || string.IsNullOrEmpty(env.FromDeviceId) || string.IsNullOrEmpty(env.SealedPayloadBase64Url))
            return;

        var peer = _trustStore.FindActiveDevice(env.FromDeviceId);
        if (peer is null) return;

        if (string.IsNullOrEmpty(env.SignatureBase64Url)) return;
        if (!_replayProtector.TryAccept(env.FromDeviceId, env.SignatureBase64Url, env.TimestampUnix))
            return;

        byte[] outerMsg = Encoding.UTF8.GetBytes($"ice|{env.SessionId}|{env.FromDeviceId}|{env.SealedPayloadBase64Url}|{env.TimestampUnix}");
        if (!DeviceIdentity.Verify(peer.GetEd25519PublicKey(), outerMsg, DeviceIdentity.FromBase64Url(env.SignatureBase64Url)))
            return;

        byte[] candJson = _trustStore.HostIdentity.OpenEnvelope(
            peer.GetX25519PublicKey(),
            DeviceIdentity.FromBase64Url(env.SealedPayloadBase64Url),
            Encoding.UTF8.GetBytes(env.SessionId ?? string.Empty));

        var cand = JsonSerializer.Deserialize<SealedIceCandidatePayload>(candJson);
        if (cand is not null)
            _activeSession.AddRemoteIceCandidate(cand);
    }

    private async Task SendEnvelopeAsync(SignalingEnvelope env)
    {
        if (!string.IsNullOrEmpty(env.ToDeviceId) &&
            await _lanServer.TrySendToDeviceAsync(env.ToDeviceId, env).ConfigureAwait(false))
        {
            return;
        }

        if (_signaling.State == SignalingConnectionState.Connected)
        {
            await _signaling.SendAsync(env).ConfigureAwait(false);
        }
    }

    public async ValueTask DisposeAsync()
    {
        await TerminateActiveSessionAsync().ConfigureAwait(false);
        await _lanServer.DisposeAsync().ConfigureAwait(false);
        await _signaling.DisposeAsync().ConfigureAwait(false);
        await _mdns.DisposeAsync().ConfigureAwait(false);
        _inputInjector.Dispose();
    }
}
