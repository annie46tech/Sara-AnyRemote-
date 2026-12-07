using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using AnyRemote.Capture;
using AnyRemote.Core.Adaptive;
using AnyRemote.Core.Config;
using AnyRemote.Core.Diagnostics;
using AnyRemote.Core.Identity;
using AnyRemote.Core.Protocol;
using AnyRemote.Core.Security;
using AnyRemote.Encoder;
using AnyRemote.Input;
using AnyRemote.Network.Signaling;
using SIPSorcery.Net;
using SIPSorceryMedia.Abstractions;

namespace AnyRemote.Network.Session;

public enum SessionPathKind
{
    Unknown,
    LanDirect,
    P2PDirect,
    TurnRelay
}

public sealed record ActiveSessionInfo(
    string SessionId,
    string ClientId,
    string ClientName,
    DateTimeOffset ConnectedAtUtc,
    SessionPathKind PathKind,
    int Width,
    int Height,
    int Fps,
    int BitrateKbps,
    int RttMs,
    bool IsAuthenticated);

/// <summary>
/// Manages one authenticated remote desktop WebRTC peer connection:
/// WGC -> D3D11 NV12 -> Media Foundation HW Encoder -> DTLS-SRTP + Dual DataChannels + SendInput.
/// </summary>
public sealed class RemoteDesktopSession : IAsyncDisposable
{
    private readonly string _sessionId;
    private readonly TrustedDevice _peer;
    private readonly DeviceIdentity _hostIdentity;
    private readonly HostSettings _settings;
    private readonly IInputInjector _inputInjector;
    private readonly bool _enableScreenCapture;
    private readonly Lock _pipelineGate = new();

    private RTCPeerConnection? _pc;
    private RTCDataChannel? _controlChannel;
    private RTCDataChannel? _mouseMoveChannel;

    private IScreenCapturer? _capturer;
    private D3D11VideoConverter? _converter;
    private HardwareVideoEncoder? _encoder;
    private AbrController? _abr;

    private readonly string _sessionChallengeNonce;
    private volatile bool _isAuthenticated;
    private volatile bool _hasVideoStarted;
    private volatile bool _disposed;
    private uint _lastMouseSeq;

    private string? _expectedRemoteDtlsFingerprint;
    private SessionPathKind _pathKind = SessionPathKind.Unknown;
    private DateTimeOffset _connectedAtUtc = DateTimeOffset.UtcNow;
    private double _lastLossPercent;
    private double _lastRttMs;
    private int _lastEncodeUs;
    private int _measuredFrames;
    private int _currentFpsMeasured;
    private long _lastStatsTimestamp = Stopwatch.GetTimestamp();
    private long _lastClientActivityTick = Stopwatch.GetTimestamp();
    private CancellationTokenSource? _telemetryCts;

    public string SessionId => _sessionId;
    public string PeerDeviceId => _peer.DeviceId;
    public bool IsAuthenticated => _isAuthenticated;
    public string ActiveEncoderName => _encoder?.EncoderName ?? "Not started";
    public string ActiveCapturerName => _capturer?.BackendName ?? "Not started";

    public void RequestKeyframe() => _encoder?.RequestKeyframe();

    public void UpdateQualityLimits(int maxHeight, int fps, int maxBitrateKbps, bool autoAdapt)
    {
        _abr?.UpdateUserLimits(maxHeight, fps, maxBitrateKbps, autoAdapt);
        _capturer?.SetTargetFps(fps);
    }

    public event Action<ActiveSessionInfo>? StatsUpdated;
    public event Action<string>? IceCandidateReady;
    public event Action<string, string>? ClipboardTextReceived;
    public event Action<string>? SessionClosed;

    public RemoteDesktopSession(
        string sessionId,
        TrustedDevice peer,
        DeviceIdentity hostIdentity,
        HostSettings settings,
        IInputInjector inputInjector,
        bool enableScreenCapture = true)
    {
        _sessionId = sessionId;
        _peer = peer;
        _hostIdentity = hostIdentity;
        _settings = settings;
        _inputInjector = inputInjector;
        _enableScreenCapture = enableScreenCapture;
        _sessionChallengeNonce = DeviceIdentity.ToBase64Url(RandomNumberGenerator.GetBytes(24));
    }

    public async Task<SealedSdpPayload> CreateOfferAsync(
        IEnumerable<IceServerDescriptor>? iceServers = null,
        bool preferHevc = false,
        CancellationToken ct = default)
    {
        InitializePeerConnection(iceServers, preferHevc);

        _controlChannel = await _pc!.createDataChannel("control", new RTCDataChannelInit { ordered = true }).ConfigureAwait(false);
        AttachControlChannel(_controlChannel);

        _mouseMoveChannel = await _pc.createDataChannel("mouse-move", new RTCDataChannelInit
        {
            ordered = false,
            maxRetransmits = 0
        }).ConfigureAwait(false);
        AttachMouseMoveChannel(_mouseMoveChannel);

        var offer = _pc.createOffer(null);
        await _pc.setLocalDescription(offer).ConfigureAwait(false);

        return new SealedSdpPayload(
            "offer",
            offer.sdp,
            _pc.DtlsCertificateFingerprint?.ToString() ?? string.Empty,
            preferHevc);
    }

    public async Task<SealedSdpPayload> AcceptOfferAndCreateAnswerAsync(
        SealedSdpPayload remoteOffer,
        IEnumerable<IceServerDescriptor>? iceServers = null,
        CancellationToken ct = default)
    {
        if (_pc is null)
        {
            InitializePeerConnection(iceServers, remoteOffer.PreferHevc);
        }

        _expectedRemoteDtlsFingerprint = remoteOffer.DtlsFingerprint;

        var setResult = _pc!.setRemoteDescription(new RTCSessionDescriptionInit
        {
            type = RTCSdpType.offer,
            sdp = remoteOffer.Sdp
        });
        if (setResult != SetDescriptionResultEnum.OK)
        {
            DiagnosticsLogger.Error(DiagnosticsCategory.Connection, $"Failed to set remote offer SDP: {setResult}");
            throw new InvalidOperationException($"Failed to set remote offer SDP: {setResult}");
        }

        var answer = _pc.createAnswer(null);
        await _pc.setLocalDescription(answer).ConfigureAwait(false);
        DiagnosticsLogger.Info(DiagnosticsCategory.Connection, $"Created WebRTC SDP answer for session {_sessionId}.");

        return new SealedSdpPayload(
            "answer",
            answer.sdp,
            _pc.DtlsCertificateFingerprint?.ToString() ?? string.Empty,
            remoteOffer.PreferHevc);
    }

    /// <summary>
    /// Handles a client-initiated ICE restart Offer (SAVPF) without dropping the authenticated session.
    /// </summary>
    public Task<SealedSdpPayload> AcceptIceRestartOfferAsync(SealedSdpPayload restartOffer, CancellationToken ct = default)
    {
        _inputInjector.ReleaseAllInputs();
        DiagnosticsLogger.Info(DiagnosticsCategory.Connection, $"Processing ICE restart offer on session {_sessionId}.");
        return AcceptOfferAndCreateAnswerAsync(restartOffer, ct: ct);
    }

    public void ApplyRemoteAnswer(SealedSdpPayload remoteAnswer)
    {
        if (_pc is null) throw new InvalidOperationException("PeerConnection not initialized.");
        _expectedRemoteDtlsFingerprint = remoteAnswer.DtlsFingerprint;

        var result = _pc.setRemoteDescription(new RTCSessionDescriptionInit
        {
            type = RTCSdpType.answer,
            sdp = remoteAnswer.Sdp
        });
        if (result != SetDescriptionResultEnum.OK)
            throw new InvalidOperationException($"Failed to apply remote answer SDP: {result}");
    }

    public void AddRemoteIceCandidate(SealedIceCandidatePayload candidate)
    {
        _pc?.addIceCandidate(new RTCIceCandidateInit
        {
            candidate = candidate.Candidate,
            sdpMid = candidate.SdpMid ?? "0",
            sdpMLineIndex = (ushort)candidate.SdpMLineIndex
        });
    }

    public void RequestIceRestart()
    {
        _inputInjector.ReleaseAllInputs();
        _pc?.restartIce();
    }

    public void SendClipboardToPeer(string text)
    {
        if (!_isAuthenticated || !_settings.AllowClipboardSync || !_peer.AllowClipboard)
            return;
        if (_controlChannel is not { IsOpened: true })
            return;

        string json = JsonSerializer.Serialize(new { type = "clipboard_sync", text });
        byte[] packet = WireCodec.Encode(new ControlJsonMessage(json));
        _controlChannel.send(packet, 0, packet.Length);
    }

    private void InitializePeerConnection(IEnumerable<IceServerDescriptor>? iceServers, bool preferHevc)
    {
        var mergedIce = new List<RTCIceServer>();
        if (iceServers is not null)
        {
            foreach (var s in iceServers)
            {
                foreach (string u in s.Urls)
                {
                    if (!string.IsNullOrWhiteSpace(u))
                    {
                        mergedIce.Add(new RTCIceServer
                        {
                            urls = u,
                            username = s.Username,
                            credential = s.Credential
                        });
                    }
                }
            }
        }
        foreach (string stun in _settings.FallbackStunUrls)
        {
            if (!string.IsNullOrWhiteSpace(stun) && mergedIce.All(x => !string.Equals(x.urls, stun, StringComparison.OrdinalIgnoreCase)))
            {
                mergedIce.Add(new RTCIceServer { urls = stun });
            }
        }
        if (_settings.ConnectivityMode != ConnectivityEnvironment.LanOnly && mergedIce.Count == 0)
        {
            mergedIce.Add(new RTCIceServer { urls = "stun:stun.l.google.com:19302" });
            mergedIce.Add(new RTCIceServer { urls = "stun:stun.cloudflare.com:3478" });
        }

        var config = new RTCConfiguration
        {
            iceServers = mergedIce
        };

        _pc = new RTCPeerConnection(config);

        var videoFormats = new List<VideoFormat>
        {
            new(VideoCodecsEnum.H264, 96, 90000, "level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e02a"),
            new(VideoCodecsEnum.H264, 97, 90000, "level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e01f"),
            new(VideoCodecsEnum.H264, 102, 90000, "level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=64002a")
        };
        if (preferHevc && _settings.PreferredCodec == PreferredVideoCodec.Hevc)
        {
            videoFormats.Add(new VideoFormat(VideoCodecsEnum.H265, 98, 90000, string.Empty));
        }

        var videoTrack = new MediaStreamTrack(videoFormats, MediaStreamStatusEnum.SendOnly);
        _pc.addTrack(videoTrack);

        _pc.onicecandidate += cand =>
        {
            if (cand is null || string.IsNullOrEmpty(cand.candidate)) return;
            if (cand.candidate.Contains("typ host"))
                _pathKind = SessionPathKind.LanDirect;
            else if (cand.candidate.Contains("typ srflx") && _pathKind == SessionPathKind.Unknown)
                _pathKind = SessionPathKind.P2PDirect;
            else if (cand.candidate.Contains("typ relay") && _pathKind == SessionPathKind.Unknown)
                _pathKind = SessionPathKind.TurnRelay;

            string candidateLine = cand.candidate.StartsWith("a=", StringComparison.OrdinalIgnoreCase)
                ? cand.candidate[2..]
                : cand.candidate;
            string payload = JsonSerializer.Serialize(new SealedIceCandidatePayload(
                candidateLine,
                string.IsNullOrEmpty(cand.sdpMid) ? cand.sdpMLineIndex.ToString() : cand.sdpMid,
                cand.sdpMLineIndex));
            IceCandidateReady?.Invoke(payload);
        };

        _pc.ondatachannel += dc =>
        {
            if (dc.label == "control")
            {
                _controlChannel = dc;
                AttachControlChannel(dc);
            }
            else if (dc.label == "mouse-move")
            {
                _mouseMoveChannel = dc;
                AttachMouseMoveChannel(dc);
            }
        };

        _pc.ondtlsstatechange += info =>
        {
            DiagnosticsLogger.Info(DiagnosticsCategory.Security, $"DTLS state={info.State} on session {_sessionId}.");
            if (info.State == RTCDtlsTransportState.connected && !string.IsNullOrEmpty(_expectedRemoteDtlsFingerprint))
            {
                string actual = info.RemoteFingerprint?.ToString()
                    ?? _pc.RemotePeerDtlsFingerprint?.ToString()
                    ?? string.Empty;
                if (!string.IsNullOrEmpty(actual) &&
                    !string.Equals(actual, _expectedRemoteDtlsFingerprint, StringComparison.OrdinalIgnoreCase))
                {
                    DiagnosticsLogger.Error(DiagnosticsCategory.Security, $"DTLS fingerprint mismatch! Expected={_expectedRemoteDtlsFingerprint}, Actual={actual}");
                    _ = CloseInternalAsync("DTLS fingerprint mismatch");
                }
            }
        };

        _pc.onconnectionstatechange += state =>
        {
            DiagnosticsLogger.Info(DiagnosticsCategory.Connection, $"WebRTC state={state} on session {_sessionId}.");
            if (state is RTCPeerConnectionState.disconnected or RTCPeerConnectionState.failed or RTCPeerConnectionState.closed)
            {
                _inputInjector.ReleaseAllInputs();
                if (state != RTCPeerConnectionState.disconnected)
                    _ = CloseInternalAsync($"Connection {state}");
            }
        };

        _pc.OnReceiveReport += (_, _, rtcp) =>
        {
            if (rtcp.ReceiverReport?.ReceptionReports is { Count: > 0 } reports)
            {
                var rr = reports[0];
                _lastLossPercent = (rr.FractionLost / 256.0) * 100.0;
                _abr?.OnNetworkSample(new NetworkMetrics(_lastLossPercent, _lastRttMs, rr.Jitter / 90.0, DateTimeOffset.UtcNow));
            }

            if (rtcp.Feedback is not null &&
                rtcp.Feedback.Header.PacketType == RTCPReportTypesEnum.PSFB &&
                rtcp.Feedback.Header.PayloadFeedbackMessageType is PSFBFeedbackTypesEnum.PLI or PSFBFeedbackTypesEnum.FIR)
            {
                _encoder?.RequestKeyframe();
            }
        };
    }

    private void AttachControlChannel(RTCDataChannel dc)
    {
        void SendChallenge()
        {
            string challenge = JsonSerializer.Serialize(new
            {
                type = "session_challenge",
                sessionId = _sessionId,
                nonce = _sessionChallengeNonce,
                hostId = _hostIdentity.DeviceId
            });
            byte[] pkt = WireCodec.Encode(new ControlJsonMessage(challenge));
            dc.send(pkt, 0, pkt.Length);
        }

        dc.onmessage += (_, _, data) =>
        {
            _lastClientActivityTick = Stopwatch.GetTimestamp();
            try
            {
                var msg = WireCodec.Decode(data);
                if (msg is ControlJsonMessage ctrl)
                {
                    HandleControlJson(ctrl.Json);
                    return;
                }

                if (!_isAuthenticated || !_settings.AllowRemoteInput) return;
                _inputInjector.ProcessMessage(msg);
            }
            catch (Exception ex)
            {
                DiagnosticsLogger.Warning(DiagnosticsCategory.Input, $"Ignored malformed control packet: {ex.Message}");
            }
        };

        dc.onclose += () => _inputInjector.ReleaseAllInputs();
        dc.onopen += SendChallenge;
        if (dc.IsOpened)
            SendChallenge();
    }

    private void AttachMouseMoveChannel(RTCDataChannel dc)
    {
        dc.onmessage += (_, _, data) =>
        {
            if (!_isAuthenticated) return;
            _lastClientActivityTick = Stopwatch.GetTimestamp();
            if (!_settings.AllowRemoteInput) return;
            try
            {
                var msg = WireCodec.Decode(data);
                switch (msg)
                {
                    case MouseAbsMessage abs:
                        if (IsNewerSequence(abs.Sequence, _lastMouseSeq))
                        {
                            _lastMouseSeq = abs.Sequence;
                            _inputInjector.ProcessMessage(abs);
                        }
                        break;
                    case MouseRelMessage rel:
                        if (IsNewerSequence(rel.Sequence, _lastMouseSeq))
                        {
                            _lastMouseSeq = rel.Sequence;
                            _inputInjector.ProcessMessage(rel);
                        }
                        break;
                }
            }
            catch (Exception ex)
            {
                DiagnosticsLogger.Warning(DiagnosticsCategory.Input, $"Ignored malformed mouse-move packet: {ex.Message}");
            }
        };
    }

    private void HandleControlJson(string json)
    {
        using var doc = JsonDocument.Parse(json);
        if (!doc.RootElement.TryGetProperty("type", out var typeProp))
            return;

        string? type = typeProp.GetString();
        switch (type)
        {
            case "session_auth":
            {
                if (!doc.RootElement.TryGetProperty("signature", out var sigProp)) return;
                string? sigB64 = sigProp.GetString();
                if (string.IsNullOrEmpty(sigB64)) return;

                byte[] signedBytes = Encoding.UTF8.GetBytes($"session|{_sessionId}|{_peer.DeviceId}|{_sessionChallengeNonce}");
                byte[] sigBytes = DeviceIdentity.FromBase64Url(sigB64);

                if (!DeviceIdentity.Verify(_peer.GetEd25519PublicKey(), signedBytes, sigBytes))
                {
                    _ = CloseInternalAsync("Invalid session auth signature");
                    return;
                }

                _isAuthenticated = true;
                _connectedAtUtc = DateTimeOffset.UtcNow;

                string ok = JsonSerializer.Serialize(new { type = "session_ready", hostId = _hostIdentity.DeviceId });
                byte[] okBytes = WireCodec.Encode(new ControlJsonMessage(ok));
                _controlChannel?.send(okBytes, 0, okBytes.Length);

                if (_enableScreenCapture && !_hasVideoStarted)
                    StartCapturePipeline();
                break;
            }

            case "quality_request":
            {
                if (!_isAuthenticated || _abr is null) return;
                int maxH = doc.RootElement.TryGetProperty("maxHeight", out var hEl) ? hEl.GetInt32() : _settings.MaxResolutionHeight;
                int fps = doc.RootElement.TryGetProperty("fps", out var fEl) ? fEl.GetInt32() : _settings.TargetFps;
                bool auto = !doc.RootElement.TryGetProperty("auto", out var aEl) || aEl.GetBoolean();
                _abr.UpdateUserLimits(maxH, fps, _settings.MaxBitrateKbps, auto);
                _capturer?.SetTargetFps(fps);
                break;
            }

            case "request_keyframe":
            {
                if (_isAuthenticated)
                    _encoder?.RequestKeyframe();
                break;
            }

            case "clipboard_sync":
            {
                if (!_isAuthenticated || !_settings.AllowClipboardSync || !_peer.AllowClipboard)
                    return;
                if (doc.RootElement.TryGetProperty("text", out var txtEl))
                {
                    string text = txtEl.GetString() ?? string.Empty;
                    ClipboardTextReceived?.Invoke(_peer.DeviceId, text);
                }
                break;
            }

            case "ping":
            {
                long clientTs = doc.RootElement.TryGetProperty("ts", out var tsEl) ? tsEl.GetInt64() : 0;
                string pong = JsonSerializer.Serialize(new { type = "pong", ts = clientTs });
                byte[] bytes = WireCodec.Encode(new ControlJsonMessage(pong));
                _controlChannel?.send(bytes, 0, bytes.Length);
                break;
            }

            case "rtt_report":
            {
                if (doc.RootElement.TryGetProperty("rttMs", out var rttEl))
                    _lastRttMs = rttEl.GetDouble();
                break;
            }
        }
    }

    private void StartCapturePipeline()
    {
        lock (_pipelineGate)
        {
            if (_hasVideoStarted || _disposed) return;
            _hasVideoStarted = true;

            try
            {
                var monitors = MonitorEnumerator.GetMonitors();
                var monitor = (_settings.SelectedMonitorIndex >= 0 && _settings.SelectedMonitorIndex < monitors.Count)
                    ? monitors[_settings.SelectedMonitorIndex]
                    : MonitorEnumerator.GetPrimaryMonitor();
                _abr = new AbrController(
                    monitor.Width,
                    monitor.Height,
                    _settings.MaxResolutionHeight,
                    _settings.TargetFps,
                    _settings.MaxBitrateKbps,
                    _settings.AdaptiveQuality);

                _capturer = ScreenCapturerFactory.CreateBest(monitor, _settings.TargetFps);
                _converter = new D3D11VideoConverter(_capturer.D3D11Device);

                var initProfile = _abr.CurrentProfile;
                bool preferHevc = _settings.PreferredCodec == PreferredVideoCodec.Hevc;
                _encoder = HardwareVideoEncoder.CreateBest(
                    _capturer.D3D11Device,
                    preferHevc,
                    initProfile.Width,
                    initProfile.Height,
                    initProfile.TargetFps,
                    initProfile.BitrateKbps,
                    _settings.PreferredEncoderBackend);

                _capturer.FrameCaptured += OnFrameCaptured;
                _capturer.Start(captureCursor: _settings.CaptureCursor);

                _telemetryCts = new CancellationTokenSource();
                _ = Task.Run(() => TelemetryLoopAsync(_telemetryCts.Token));
            }
            catch (Exception ex)
            {
                _hasVideoStarted = false;
                DiagnosticsLogger.Error(DiagnosticsCategory.Capture, "Failed to start desktop capture/encode pipeline", ex);

                if (_capturer is not null)
                {
                    _capturer.FrameCaptured -= OnFrameCaptured;
                    _capturer.Dispose();
                    _capturer = null;
                }
                _encoder?.Dispose();
                _encoder = null;
                _converter?.Dispose();
                _converter = null;

                try
                {
                    if (_controlChannel is { IsOpened: true })
                    {
                        byte[] errPkt = WireCodec.Encode(new ControlJsonMessage(
                            JsonSerializer.Serialize(new { type = "capture_error", message = ex.Message })));
                        _controlChannel.send(errPkt, 0, errPkt.Length);
                    }
                }
                catch { }
            }
        }
    }

    private void OnFrameCaptured(CapturedFrameEventArgs frame)
    {
        if (_disposed || !_isAuthenticated || _pc is null || _pc.IsClosed)
            return;

        lock (_pipelineGate)
        {
            if (_converter is null || _encoder is null || _abr is null)
                return;

            var profile = _abr.CurrentProfile;
            _encoder.Configure(profile.Width, profile.Height, profile.TargetFps, profile.BitrateKbps);

            var nv12 = _converter.ConvertBgraToNv12(frame.BgraTexture, profile.Width, profile.Height);
            var encodedFrames = _encoder.EncodeNv12Texture(nv12);

            uint rtpDuration = (uint)(90_000 / Math.Max(15, profile.TargetFps));
            foreach (var ef in encodedFrames)
            {
                _pc.SendVideo(rtpDuration, ef.AnnexBNalBytes);
                _lastEncodeUs = ef.EncodeTimeMicroseconds;
                Interlocked.Increment(ref _measuredFrames);
            }
        }
    }

    private async Task TelemetryLoopAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested && !_disposed)
        {
            try
            {
                await Task.Delay(500, ct).ConfigureAwait(false);
                long now = Stopwatch.GetTimestamp();

                // Stuck-key watchdog: if keys/buttons are held while client goes silent > 5s, release safely
                if ((_inputInjector.ActivePressedKeyCount > 0 || _inputInjector.ActiveMouseButtons != MouseButtonMask.None) &&
                    (now - _lastClientActivityTick) > Stopwatch.Frequency * 5)
                {
                    DiagnosticsLogger.Warning(DiagnosticsCategory.Input, "Client activity timeout while inputs held; releasing keys.");
                    _inputInjector.ReleaseAllInputs();
                }

                // Idle session auto-disconnect watchdog
                if (_settings.IdleTimeoutMinutes > 0 &&
                    (now - _lastClientActivityTick) > Stopwatch.Frequency * 60L * _settings.IdleTimeoutMinutes)
                {
                    DiagnosticsLogger.Info(DiagnosticsCategory.Connection, $"Idle timeout ({_settings.IdleTimeoutMinutes} min) reached; ending session.");
                    _inputInjector.ReleaseAllInputs();
                    _ = CloseInternalAsync("Idle timeout reached");
                    break;
                }

                double elapsedSec = Math.Max(0.1, (double)(now - _lastStatsTimestamp) / Stopwatch.Frequency);
                int frames = Interlocked.Exchange(ref _measuredFrames, 0);
                _currentFpsMeasured = (int)Math.Round(frames / elapsedSec);
                _lastStatsTimestamp = now;

                var p = _abr?.CurrentProfile ?? new StreamProfile(1920, 1080, 60, 8000);
                var info = new ActiveSessionInfo(
                    _sessionId,
                    _peer.DeviceId,
                    _peer.DeviceName,
                    _connectedAtUtc,
                    _pathKind,
                    p.Width,
                    p.Height,
                    _currentFpsMeasured,
                    p.BitrateKbps,
                    (int)Math.Round(_lastRttMs),
                    _isAuthenticated);

                StatsUpdated?.Invoke(info);

                if (_isAuthenticated && _controlChannel is { IsOpened: true })
                {
                    var tele = new TelemetryMessage(
                        (ushort)p.Width,
                        (ushort)p.Height,
                        (byte)Math.Clamp(_currentFpsMeasured, 0, 255),
                        (byte)Math.Clamp((int)Math.Round(_lastLossPercent * 10), 0, 255),
                        (ushort)Math.Clamp(p.BitrateKbps, 0, ushort.MaxValue),
                        (ushort)Math.Clamp((int)Math.Round(_lastRttMs), 0, ushort.MaxValue),
                        (ushort)Math.Clamp(_lastEncodeUs / 10, 0, ushort.MaxValue),
                        _encoder?.IsHardware ?? false,
                        _encoder?.Codec == VideoCodecKind.Hevc);
                    byte[] pkt = WireCodec.Encode(tele);
                    _controlChannel.send(pkt, 0, pkt.Length);
                }
            }
            catch (OperationCanceledException) { break; }
            catch { }
        }
    }

    private static bool IsNewerSequence(uint incoming, uint current)
        => unchecked((int)(incoming - current)) > 0 || (incoming == 1 && current == 0);

    private async Task CloseInternalAsync(string reason)
    {
        if (_disposed) return;
        await DisposeAsync().ConfigureAwait(false);
        SessionClosed?.Invoke(reason);
    }

    public async ValueTask DisposeAsync()
    {
        if (_disposed) return;
        _disposed = true;

        _inputInjector.ReleaseAllInputs();

        if (_telemetryCts is not null)
        {
            _telemetryCts.Cancel();
            _telemetryCts.Dispose();
            _telemetryCts = null;
        }

        lock (_pipelineGate)
        {
            if (_capturer is not null)
            {
                _capturer.FrameCaptured -= OnFrameCaptured;
                _capturer.Dispose();
                _capturer = null;
            }
            _encoder?.Dispose();
            _encoder = null;
            _converter?.Dispose();
            _converter = null;
        }

        try
        {
            _controlChannel?.close();
            _mouseMoveChannel?.close();
            _pc?.close();
            _pc?.Dispose();
        }
        catch { }

        // Encourage timely Gen2 reclamation of native-backed DXGI/MF/SIPSorcery session buffers across rapid reconnects.
        GC.Collect(2, GCCollectionMode.Optimized, blocking: false);
    }
}
