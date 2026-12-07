using System.Security.Cryptography;
using System.Text.Json;
using AnyRemote.Core.Identity;

namespace AnyRemote.Core.Security;

public sealed record TrustedDevice
{
    public required string DeviceId { get; init; }
    public required string DeviceName { get; set; }
    public required string Platform { get; init; }
    public required string Ed25519PublicKeyBase64 { get; init; }
    public required string X25519PublicKeyBase64 { get; init; }
    public DateTimeOffset PairedAtUtc { get; init; } = DateTimeOffset.UtcNow;
    public DateTimeOffset LastSeenUtc { get; set; } = DateTimeOffset.UtcNow;
    public bool AllowClipboard { get; set; }
    public bool RequireApprovalPerSession { get; set; }
    public bool AlwaysTrust { get; set; }
    public bool IsRevoked { get; set; }

    public byte[] GetEd25519PublicKey() => Convert.FromBase64String(Ed25519PublicKeyBase64);
    public byte[] GetX25519PublicKey() => Convert.FromBase64String(X25519PublicKeyBase64);
}

/// <summary>
/// Encrypts and persists the host cryptographic identity and trusted peer list
/// using Windows Data Protection API (DPAPI) scoped to the current Windows user.
/// </summary>
public sealed class DpapiTrustStore
{
    private static readonly JsonSerializerOptions JsonOpts = new() { WriteIndented = true };
    private static readonly byte[] AdditionalEntropy = "AnyRemote-TrustStore-v1"u8.ToArray();

    private readonly string _storePath;
    private readonly Lock _gate = new();
    private StoreDocument _doc;

    public DpapiTrustStore(string? storePath = null)
    {
        _storePath = storePath ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "AnyRemote",
            "trust-store.dat");

        _doc = LoadOrCreate();
    }

    public DeviceIdentity HostIdentity => new(
        Convert.FromBase64String(_doc.Ed25519PrivateKeyBase64),
        Convert.FromBase64String(_doc.Ed25519PublicKeyBase64),
        Convert.FromBase64String(_doc.X25519PrivateKeyBase64),
        Convert.FromBase64String(_doc.X25519PublicKeyBase64),
        "PC");

    public IReadOnlyList<TrustedDevice> GetTrustedDevices(bool includeRevoked = false)
    {
        lock (_gate)
        {
            return _doc.TrustedDevices
                .Where(d => includeRevoked || !d.IsRevoked)
                .OrderByDescending(d => d.LastSeenUtc)
                .ToList();
        }
    }

    public TrustedDevice? FindActiveDevice(string deviceId)
    {
        lock (_gate)
        {
            return _doc.TrustedDevices.FirstOrDefault(
                d => string.Equals(d.DeviceId, deviceId, StringComparison.OrdinalIgnoreCase) && !d.IsRevoked);
        }
    }

    public void AddOrUpdateTrustedDevice(TrustedDevice device)
    {
        lock (_gate)
        {
            _doc.TrustedDevices.RemoveAll(d => string.Equals(d.DeviceId, device.DeviceId, StringComparison.OrdinalIgnoreCase));
            _doc.TrustedDevices.Add(device);
            SaveLocked();
        }
    }

    public bool RevokeDevice(string deviceId)
    {
        lock (_gate)
        {
            var existing = _doc.TrustedDevices.FirstOrDefault(
                d => string.Equals(d.DeviceId, deviceId, StringComparison.OrdinalIgnoreCase));
            if (existing is null) return false;

            existing.IsRevoked = true;
            SaveLocked();
            return true;
        }
    }

    public void UpdateLastSeen(string deviceId)
    {
        lock (_gate)
        {
            var existing = _doc.TrustedDevices.FirstOrDefault(
                d => string.Equals(d.DeviceId, deviceId, StringComparison.OrdinalIgnoreCase) && !d.IsRevoked);
            if (existing is null) return;

            existing.LastSeenUtc = DateTimeOffset.UtcNow;
            SaveLocked();
        }
    }

    private StoreDocument LoadOrCreate()
    {
        if (File.Exists(_storePath))
        {
            byte[] encrypted = File.ReadAllBytes(_storePath);
            byte[] jsonBytes = ProtectedData.Unprotect(encrypted, AdditionalEntropy, DataProtectionScope.CurrentUser);
            var loaded = JsonSerializer.Deserialize<StoreDocument>(jsonBytes, JsonOpts);
            if (loaded is not null)
                return loaded;
        }

        var id = DeviceIdentity.Generate("PC");
        var fresh = new StoreDocument
        {
            Ed25519PrivateKeyBase64 = Convert.ToBase64String(id.Ed25519PrivateKey),
            Ed25519PublicKeyBase64 = Convert.ToBase64String(id.Ed25519PublicKey),
            X25519PrivateKeyBase64 = Convert.ToBase64String(id.X25519PrivateKey),
            X25519PublicKeyBase64 = Convert.ToBase64String(id.X25519PublicKey),
            TrustedDevices = []
        };

        Directory.CreateDirectory(Path.GetDirectoryName(_storePath)!);
        byte[] plain = JsonSerializer.SerializeToUtf8Bytes(fresh, JsonOpts);
        byte[] cipher = ProtectedData.Protect(plain, AdditionalEntropy, DataProtectionScope.CurrentUser);
        File.WriteAllBytes(_storePath, cipher);
        return fresh;
    }

    private void SaveLocked()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(_storePath)!);
        byte[] plain = JsonSerializer.SerializeToUtf8Bytes(_doc, JsonOpts);
        byte[] cipher = ProtectedData.Protect(plain, AdditionalEntropy, DataProtectionScope.CurrentUser);
        string tmp = _storePath + ".tmp";
        File.WriteAllBytes(tmp, cipher);
        File.Move(tmp, _storePath, overwrite: true);
    }

    private sealed class StoreDocument
    {
        public required string Ed25519PrivateKeyBase64 { get; init; }
        public required string Ed25519PublicKeyBase64 { get; init; }
        public required string X25519PrivateKeyBase64 { get; init; }
        public required string X25519PublicKeyBase64 { get; init; }
        public List<TrustedDevice> TrustedDevices { get; init; } = [];
    }
}
