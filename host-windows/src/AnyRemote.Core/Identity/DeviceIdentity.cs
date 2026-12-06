using System.Security.Cryptography;
using Org.BouncyCastle.Crypto.Parameters;
using Org.BouncyCastle.Crypto.Signers;
using Org.BouncyCastle.Security;

namespace AnyRemote.Core.Identity;

/// <summary>
/// Long-term cryptographic identity for a device (Ed25519 for authentication/signing
/// and X25519 for E2E sealed signaling envelopes).
/// </summary>
public sealed class DeviceIdentity
{
    private const string CrockfordAlphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    private static readonly SecureRandom Rng = new();

    public string DeviceId { get; }
    public byte[] Ed25519PrivateKey { get; }
    public byte[] Ed25519PublicKey { get; }
    public byte[] X25519PrivateKey { get; }
    public byte[] X25519PublicKey { get; }

    public DeviceIdentity(
        byte[] ed25519PrivateKey,
        byte[] ed25519PublicKey,
        byte[] x25519PrivateKey,
        byte[] x25519PublicKey,
        string prefix = "PC")
    {
        if (ed25519PrivateKey.Length != 32) throw new ArgumentException("Ed25519 private key must be 32 bytes.", nameof(ed25519PrivateKey));
        if (ed25519PublicKey.Length != 32) throw new ArgumentException("Ed25519 public key must be 32 bytes.", nameof(ed25519PublicKey));
        if (x25519PrivateKey.Length != 32) throw new ArgumentException("X25519 private key must be 32 bytes.", nameof(x25519PrivateKey));
        if (x25519PublicKey.Length != 32) throw new ArgumentException("X25519 public key must be 32 bytes.", nameof(x25519PublicKey));

        Ed25519PrivateKey = ed25519PrivateKey.ToArray();
        Ed25519PublicKey = ed25519PublicKey.ToArray();
        X25519PrivateKey = x25519PrivateKey.ToArray();
        X25519PublicKey = x25519PublicKey.ToArray();
        DeviceId = DeriveDeviceId(Ed25519PublicKey, prefix);
    }

    /// <summary>
    /// Generates a fresh Ed25519 + X25519 identity keypair.
    /// </summary>
    public static DeviceIdentity Generate(string prefix = "PC")
    {
        var edPriv = new Ed25519PrivateKeyParameters(Rng);
        var edPub = edPriv.GeneratePublicKey();

        var xPriv = new X25519PrivateKeyParameters(Rng);
        var xPub = xPriv.GeneratePublicKey();

        return new DeviceIdentity(
            edPriv.GetEncoded(),
            edPub.GetEncoded(),
            xPriv.GetEncoded(),
            xPub.GetEncoded(),
            prefix);
    }

    /// <summary>
    /// Derives a deterministic, human-readable Device ID from an Ed25519 public key
    /// (e.g., PC-8F3K-92MA).
    /// </summary>
    public static string DeriveDeviceId(ReadOnlySpan<byte> ed25519PublicKey, string prefix = "PC")
    {
        Span<byte> hash = stackalloc byte[32];
        SHA256.HashData(ed25519PublicKey, hash);

        // Encode first 40 bits (5 bytes -> 8 Crockford Base32 characters) as XXXX-XXXX
        ulong val = 0;
        for (int i = 0; i < 5; i++)
        {
            val = (val << 8) | hash[i];
        }

        Span<char> chars = stackalloc char[8];
        for (int i = 7; i >= 0; i--)
        {
            chars[i] = CrockfordAlphabet[(int)(val & 0x1F)];
            val >>= 5;
        }

        return $"{prefix}-{chars[..4]}-{chars[4..]}";
    }

    public byte[] Sign(ReadOnlySpan<byte> message)
    {
        var priv = new Ed25519PrivateKeyParameters(Ed25519PrivateKey);
        var signer = new Ed25519Signer();
        signer.Init(true, priv);
        signer.BlockUpdate(message.ToArray(), 0, message.Length);
        return signer.GenerateSignature();
    }

    public static bool Verify(ReadOnlySpan<byte> ed25519PublicKey, ReadOnlySpan<byte> message, ReadOnlySpan<byte> signature)
    {
        if (ed25519PublicKey.Length != 32 || signature.Length != 64)
            return false;

        var pub = new Ed25519PublicKeyParameters(ed25519PublicKey.ToArray());
        var verifier = new Ed25519Signer();
        verifier.Init(false, pub);
        verifier.BlockUpdate(message.ToArray(), 0, message.Length);
        return verifier.VerifySignature(signature.ToArray());
    }

    /// <summary>
    /// Encrypts and authenticates a signaling envelope using RFC 9180 HPKE Base Mode
    /// (DHKEM(X25519, HKDF-SHA256), HKDF-SHA256, ChaCha20Poly1305) for forward secrecy.
    /// </summary>
    public byte[] SealEnvelope(ReadOnlySpan<byte> peerX25519PublicKey, ReadOnlySpan<byte> plaintext, ReadOnlySpan<byte> aad = default)
        => HpkeEnvelope.SealBase(peerX25519PublicKey, plaintext, info: "anyremote-signaling-v1"u8, aad: aad);

    /// <summary>
    /// Decrypts and verifies an RFC 9180 HPKE sealed signaling envelope.
    /// </summary>
    public byte[] OpenEnvelope(ReadOnlySpan<byte> peerX25519PublicKey, ReadOnlySpan<byte> sealedBytes, ReadOnlySpan<byte> aad = default)
        => HpkeEnvelope.OpenBase(X25519PrivateKey, X25519PublicKey, sealedBytes, info: "anyremote-signaling-v1"u8, aad: aad);

    public static string ToBase64Url(ReadOnlySpan<byte> bytes)
        => Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    public static byte[] FromBase64Url(string value)
    {
        string s = value.Replace('-', '+').Replace('_', '/');
        switch (s.Length % 4)
        {
            case 2: s += "=="; break;
            case 3: s += "="; break;
        }
        return Convert.FromBase64String(s);
    }
}
