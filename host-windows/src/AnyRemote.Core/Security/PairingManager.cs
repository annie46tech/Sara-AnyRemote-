using System.Security.Cryptography;
using System.Text;
using AnyRemote.Core.Identity;

namespace AnyRemote.Core.Security;

public sealed record PairingOffer
{
    public required string HostId { get; init; }
    public required string HostName { get; init; }
    public required string PairingSecretBase64Url { get; init; }
    public required string ManualPairCode { get; init; }
    public required string QrUri { get; init; }
    public required DateTimeOffset ExpiresAtUtc { get; init; }
}

public sealed record PairingRequest
{
    public required string ClientId { get; init; }
    public required string ClientName { get; init; }
    public required string Platform { get; init; }
    public required byte[] ClientEd25519PublicKey { get; init; }
    public required byte[] ClientX25519PublicKey { get; init; }
    public required string PairingSecretBase64Url { get; init; }
    public required byte[] Signature { get; init; }
    public required long TimestampUnix { get; init; }
}

public sealed record PendingPairingApproval
{
    public required PairingRequest Request { get; init; }
    public required string ShortAuthString { get; init; }
    public bool AlwaysTrustApproved { get; set; } = true;
}

/// <summary>
/// Manages single-use 120-second QR &amp; manual pairing offers and cryptographic
/// client pairing validation with explicit PC-owner approval.
/// </summary>
public sealed class PairingManager
{
    private readonly DpapiTrustStore _trustStore;
    private readonly Lock _gate = new();
    private ActiveOffer? _activeOffer;

    public PairingManager(DpapiTrustStore trustStore)
    {
        _trustStore = trustStore;
    }

    public PairingOffer CreatePairingOffer(string hostName, string signalingUrl, TimeSpan? ttl = null)
    {
        var identity = _trustStore.HostIdentity;
        DateTimeOffset expires = DateTimeOffset.UtcNow.Add(ttl ?? TimeSpan.FromSeconds(120));
        long expUnix = expires.ToUnixTimeSeconds();

        byte[] secretBytes = RandomNumberGenerator.GetBytes(16);
        string secretB64Url = DeviceIdentity.ToBase64Url(secretBytes);
        string manualCode = GenerateSixDigitCode();

        string hpub = DeviceIdentity.ToBase64Url(identity.Ed25519PublicKey);
        string hxpub = DeviceIdentity.ToBase64Url(identity.X25519PublicKey);
        string payloadToSign = $"v1|{identity.DeviceId}|{hpub}|{hxpub}|{secretB64Url}|{expUnix}|{signalingUrl}";
        byte[] sig = identity.Sign(Encoding.UTF8.GetBytes(payloadToSign));
        string sigB64Url = DeviceIdentity.ToBase64Url(sig);

        string qrUri =
            $"anyremote://pair?v=1" +
            $"&hid={Uri.EscapeDataString(identity.DeviceId)}" +
            $"&hname={Uri.EscapeDataString(hostName)}" +
            $"&hpub={hpub}" +
            $"&hxpub={hxpub}" +
            $"&code={secretB64Url}" +
            $"&mcode={manualCode}" +
            $"&exp={expUnix}" +
            $"&ctrl={Uri.EscapeDataString(signalingUrl)}" +
            $"&sig={sigB64Url}";

        lock (_gate)
        {
            _activeOffer = new ActiveOffer(secretB64Url, manualCode, expires, Consumed: false);
        }

        return new PairingOffer
        {
            HostId = identity.DeviceId,
            HostName = hostName,
            PairingSecretBase64Url = secretB64Url,
            ManualPairCode = manualCode,
            QrUri = qrUri,
            ExpiresAtUtc = expires
        };
    }

    public PendingPairingApproval ValidatePairingRequest(PairingRequest request)
    {
        lock (_gate)
        {
            if (_activeOffer is null || _activeOffer.Consumed)
                throw new InvalidOperationException("No active pairing offer is open.");

            if (DateTimeOffset.UtcNow > _activeOffer.ExpiresAtUtc)
                throw new InvalidOperationException("Pairing code has expired.");

            bool secretMatches =
                CryptographicOperations.FixedTimeEquals(
                    Encoding.UTF8.GetBytes(request.PairingSecretBase64Url),
                    Encoding.UTF8.GetBytes(_activeOffer.SecretBase64Url))
                || CryptographicOperations.FixedTimeEquals(
                    Encoding.UTF8.GetBytes(request.PairingSecretBase64Url),
                    Encoding.UTF8.GetBytes(_activeOffer.ManualCode));

            if (!secretMatches)
                throw new UnauthorizedAccessException("Invalid pairing secret.");

            string expectedPrefix = string.Equals(request.Platform, "web", StringComparison.OrdinalIgnoreCase)
                ? "WEB"
                : "MOB";
            string expectedClientId = DeviceIdentity.DeriveDeviceId(request.ClientEd25519PublicKey, expectedPrefix);
            if (!string.Equals(expectedClientId, request.ClientId, StringComparison.OrdinalIgnoreCase))
                throw new UnauthorizedAccessException("Client ID does not match public key.");

            string signedPayload =
                $"pair-req|{_trustStore.HostIdentity.DeviceId}|{request.ClientId}|" +
                $"{DeviceIdentity.ToBase64Url(request.ClientX25519PublicKey)}|" +
                $"{request.PairingSecretBase64Url}|{request.TimestampUnix}";

            if (!DeviceIdentity.Verify(request.ClientEd25519PublicKey, Encoding.UTF8.GetBytes(signedPayload), request.Signature))
                throw new UnauthorizedAccessException("Invalid client Ed25519 signature.");

            string sas = ComputeShortAuthString(
                _trustStore.HostIdentity.Ed25519PublicKey,
                request.ClientEd25519PublicKey,
                Encoding.UTF8.GetBytes(_activeOffer.SecretBase64Url));

            return new PendingPairingApproval
            {
                Request = request,
                ShortAuthString = sas
            };
        }
    }

    public TrustedDevice ApprovePairing(PendingPairingApproval pending, bool allowClipboard = false)
    {
        lock (_gate)
        {
            if (_activeOffer is null || _activeOffer.Consumed || DateTimeOffset.UtcNow > _activeOffer.ExpiresAtUtc)
                throw new InvalidOperationException("Pairing offer is no longer valid.");

            _activeOffer = _activeOffer with { Consumed = true };
        }

        var trusted = new TrustedDevice
        {
            DeviceId = pending.Request.ClientId,
            DeviceName = pending.Request.ClientName,
            Platform = pending.Request.Platform,
            Ed25519PublicKeyBase64 = Convert.ToBase64String(pending.Request.ClientEd25519PublicKey),
            X25519PublicKeyBase64 = Convert.ToBase64String(pending.Request.ClientX25519PublicKey),
            PairedAtUtc = DateTimeOffset.UtcNow,
            LastSeenUtc = DateTimeOffset.UtcNow,
            AllowClipboard = allowClipboard,
            AlwaysTrust = pending.AlwaysTrustApproved,
            RequireApprovalPerSession = !pending.AlwaysTrustApproved,
            IsRevoked = false
        };

        _trustStore.AddOrUpdateTrustedDevice(trusted);
        return trusted;
    }

    public void DenyPairing()
    {
        lock (_gate)
        {
            if (_activeOffer is not null)
                _activeOffer = _activeOffer with { Consumed = true };
        }
    }

    /// <summary>
    /// Computes a deterministic 6-digit Short Auth String (SAS) shown on both devices.
    /// </summary>
    public static string ComputeShortAuthString(
        ReadOnlySpan<byte> hostPub,
        ReadOnlySpan<byte> clientPub,
        ReadOnlySpan<byte> pairSecret)
    {
        using var hasher = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        hasher.AppendData("anyremote-sas-v1"u8);
        hasher.AppendData(hostPub);
        hasher.AppendData(clientPub);
        hasher.AppendData(pairSecret);
        byte[] digest = hasher.GetHashAndReset();
        uint code = (uint)((digest[0] << 24) | (digest[1] << 16) | (digest[2] << 8) | digest[3]) % 1_000_000;
        return code.ToString("D6");
    }

    private static string GenerateSixDigitCode()
        => RandomNumberGenerator.GetInt32(100_000, 1_000_000).ToString("D6");

    private sealed record ActiveOffer(
        string SecretBase64Url,
        string ManualCode,
        DateTimeOffset ExpiresAtUtc,
        bool Consumed);
}
