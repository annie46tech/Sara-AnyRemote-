using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;
using Org.BouncyCastle.Crypto.Agreement;
using Org.BouncyCastle.Crypto.Parameters;
using Org.BouncyCastle.Security;

namespace AnyRemote.Core.Identity;

/// <summary>
/// Standardized RFC 9180 HPKE Base Mode implementation:
/// KEM = DHKEM(X25519, HKDF-SHA256) (0x0020),
/// KDF = HKDF-SHA256 (0x0001),
/// AEAD = ChaCha20Poly1305 (0x0003).
/// </summary>
public static class HpkeEnvelope
{
    public const int EncSize = 32;
    public const int TagSize = 16;

    private static readonly byte[] VersionPrefix = Encoding.ASCII.GetBytes("HPKE-v1");
    private static readonly byte[] KemSuiteId = [0x4B, 0x45, 0x4D, 0x00, 0x20]; // "KEM" || 0x0020
    private static readonly byte[] HpkeSuiteId = [0x48, 0x50, 0x4B, 0x45, 0x00, 0x20, 0x00, 0x01, 0x00, 0x03]; // "HPKE" || 0x0020 || 0x0001 || 0x0003
    private static readonly SecureRandom Rng = new();

    /// <summary>
    /// Seals plaintext under recipient's static X25519 public key using RFC 9180 HPKE Mode Base.
    /// Returns [32-byte enc][ciphertext][16-byte tag].
    /// </summary>
    public static byte[] SealBase(
        ReadOnlySpan<byte> recipientPublicKey,
        ReadOnlySpan<byte> plaintext,
        ReadOnlySpan<byte> info = default,
        ReadOnlySpan<byte> aad = default)
    {
        if (recipientPublicKey.Length != 32)
            throw new ArgumentException("Recipient X25519 public key must be 32 bytes.", nameof(recipientPublicKey));

        var ephPriv = new X25519PrivateKeyParameters(Rng);
        var ephPub = ephPriv.GeneratePublicKey();
        byte[] enc = ephPub.GetEncoded();

        byte[] sharedSecret = DeriveKemSharedSecret(ephPriv.GetEncoded(), enc, recipientPublicKey);
        return SealWithSharedSecret(enc, sharedSecret, plaintext, info, aad);
    }

    /// <summary>
    /// Deterministic RFC 9180 HPKE Encap helper (exposed for RFC 9180 Appendix A test vector verification).
    /// </summary>
    public static byte[] DeriveKemSharedSecret(
        ReadOnlySpan<byte> senderEphemeralPrivateKey,
        ReadOnlySpan<byte> senderEphemeralPublicKey,
        ReadOnlySpan<byte> recipientPublicKey)
    {
        if (senderEphemeralPrivateKey.Length != 32 || senderEphemeralPublicKey.Length != 32 || recipientPublicKey.Length != 32)
            throw new ArgumentException("X25519 keys must be 32 bytes.");

        byte[] dh = ComputeX25519Dh(senderEphemeralPrivateKey, recipientPublicKey);
        byte[] kemContext = new byte[64];
        senderEphemeralPublicKey.CopyTo(kemContext.AsSpan(0, 32));
        recipientPublicKey.CopyTo(kemContext.AsSpan(32, 32));

        try
        {
            byte[] eaePrk = LabeledExtract(ReadOnlySpan<byte>.Empty, KemSuiteId, "eae_prk"u8, dh);
            try
            {
                return LabeledExpand(eaePrk, KemSuiteId, "shared_secret"u8, kemContext, 32);
            }
            finally
            {
                CryptographicOperations.ZeroMemory(eaePrk);
            }
        }
        finally
        {
            CryptographicOperations.ZeroMemory(dh);
        }
    }

    public static byte[] OpenBase(
        ReadOnlySpan<byte> recipientPrivateKey,
        ReadOnlySpan<byte> recipientPublicKey,
        ReadOnlySpan<byte> sealedEnvelope,
        ReadOnlySpan<byte> info = default,
        ReadOnlySpan<byte> aad = default)
    {
        if (recipientPrivateKey.Length != 32 || recipientPublicKey.Length != 32)
            throw new ArgumentException("X25519 keys must be 32 bytes.");
        if (sealedEnvelope.Length < EncSize + TagSize)
            throw new CryptographicException("HPKE envelope shorter than minimum enc + tag length.");

        ReadOnlySpan<byte> enc = sealedEnvelope[..EncSize];
        ReadOnlySpan<byte> ctWithTag = sealedEnvelope[EncSize..];
        int cipherLen = ctWithTag.Length - TagSize;
        ReadOnlySpan<byte> ciphertext = ctWithTag[..cipherLen];
        ReadOnlySpan<byte> tag = ctWithTag[cipherLen..];

        byte[] sharedSecret;
        byte[] dh = ComputeX25519Dh(recipientPrivateKey, enc);
        byte[] kemContext = new byte[64];
        enc.CopyTo(kemContext.AsSpan(0, 32));
        recipientPublicKey.CopyTo(kemContext.AsSpan(32, 32));

        try
        {
            byte[] eaePrk = LabeledExtract(ReadOnlySpan<byte>.Empty, KemSuiteId, "eae_prk"u8, dh);
            try
            {
                sharedSecret = LabeledExpand(eaePrk, KemSuiteId, "shared_secret"u8, kemContext, 32);
            }
            finally
            {
                CryptographicOperations.ZeroMemory(eaePrk);
            }
        }
        finally
        {
            CryptographicOperations.ZeroMemory(dh);
        }

        try
        {
            (byte[] key, byte[] baseNonce) = KeyScheduleBase(sharedSecret, info);
            try
            {
                byte[] plaintext = new byte[cipherLen];
                using var aead = new System.Security.Cryptography.ChaCha20Poly1305(key);
                aead.Decrypt(baseNonce, ciphertext, tag, plaintext, aad);
                return plaintext;
            }
            finally
            {
                CryptographicOperations.ZeroMemory(key);
                CryptographicOperations.ZeroMemory(baseNonce);
            }
        }
        finally
        {
            CryptographicOperations.ZeroMemory(sharedSecret);
        }
    }

    internal static (byte[] Key, byte[] BaseNonce) KeyScheduleBase(ReadOnlySpan<byte> sharedSecret, ReadOnlySpan<byte> info)
    {
        byte[] pskIdHash = LabeledExtract(ReadOnlySpan<byte>.Empty, HpkeSuiteId, "psk_id_hash"u8, ReadOnlySpan<byte>.Empty);
        byte[] infoHash = LabeledExtract(ReadOnlySpan<byte>.Empty, HpkeSuiteId, "info_hash"u8, info);

        byte[] ksContext = new byte[1 + 32 + 32];
        ksContext[0] = 0x00; // mode_base
        Buffer.BlockCopy(pskIdHash, 0, ksContext, 1, 32);
        Buffer.BlockCopy(infoHash, 0, ksContext, 33, 32);

        byte[] secret = LabeledExtract(sharedSecret, HpkeSuiteId, "secret"u8, ReadOnlySpan<byte>.Empty);
        try
        {
            byte[] key = LabeledExpand(secret, HpkeSuiteId, "key"u8, ksContext, 32);
            byte[] baseNonce = LabeledExpand(secret, HpkeSuiteId, "base_nonce"u8, ksContext, 12);
            return (key, baseNonce);
        }
        finally
        {
            CryptographicOperations.ZeroMemory(secret);
        }
    }

    private static byte[] SealWithSharedSecret(
        byte[] enc,
        byte[] sharedSecret,
        ReadOnlySpan<byte> plaintext,
        ReadOnlySpan<byte> info,
        ReadOnlySpan<byte> aad)
    {
        try
        {
            (byte[] key, byte[] baseNonce) = KeyScheduleBase(sharedSecret, info);
            try
            {
                byte[] output = new byte[EncSize + plaintext.Length + TagSize];
                Buffer.BlockCopy(enc, 0, output, 0, EncSize);

                Span<byte> ctSpan = output.AsSpan(EncSize, plaintext.Length);
                Span<byte> tagSpan = output.AsSpan(EncSize + plaintext.Length, TagSize);

                using var aead = new System.Security.Cryptography.ChaCha20Poly1305(key);
                aead.Encrypt(baseNonce, plaintext, ctSpan, tagSpan, aad);
                return output;
            }
            finally
            {
                CryptographicOperations.ZeroMemory(key);
                CryptographicOperations.ZeroMemory(baseNonce);
            }
        }
        finally
        {
            CryptographicOperations.ZeroMemory(sharedSecret);
        }
    }

    private static byte[] ComputeX25519Dh(ReadOnlySpan<byte> myPriv, ReadOnlySpan<byte> peerPub)
    {
        var priv = new X25519PrivateKeyParameters(myPriv.ToArray());
        var pub = new X25519PublicKeyParameters(peerPub.ToArray());
        var agreement = new X25519Agreement();
        agreement.Init(priv);
        byte[] dh = new byte[agreement.AgreementSize];
        agreement.CalculateAgreement(pub, dh, 0);
        return dh;
    }

    private static byte[] LabeledExtract(
        ReadOnlySpan<byte> salt,
        ReadOnlySpan<byte> suiteId,
        ReadOnlySpan<byte> label,
        ReadOnlySpan<byte> ikm)
    {
        byte[] labeledIkm = new byte[VersionPrefix.Length + suiteId.Length + label.Length + ikm.Length];
        int pos = 0;
        VersionPrefix.CopyTo(labeledIkm.AsSpan(pos)); pos += VersionPrefix.Length;
        suiteId.CopyTo(labeledIkm.AsSpan(pos)); pos += suiteId.Length;
        label.CopyTo(labeledIkm.AsSpan(pos)); pos += label.Length;
        ikm.CopyTo(labeledIkm.AsSpan(pos));

        return HKDF.Extract(HashAlgorithmName.SHA256, labeledIkm, salt.IsEmpty ? null : salt.ToArray());
    }

    private static byte[] LabeledExpand(
        ReadOnlySpan<byte> prk,
        ReadOnlySpan<byte> suiteId,
        ReadOnlySpan<byte> label,
        ReadOnlySpan<byte> info,
        int length)
    {
        byte[] labeledInfo = new byte[2 + VersionPrefix.Length + suiteId.Length + label.Length + info.Length];
        BinaryPrimitives.WriteUInt16BigEndian(labeledInfo.AsSpan(0, 2), (ushort)length);
        int pos = 2;
        VersionPrefix.CopyTo(labeledInfo.AsSpan(pos)); pos += VersionPrefix.Length;
        suiteId.CopyTo(labeledInfo.AsSpan(pos)); pos += suiteId.Length;
        label.CopyTo(labeledInfo.AsSpan(pos)); pos += label.Length;
        info.CopyTo(labeledInfo.AsSpan(pos));

        byte[] okm = new byte[length];
        HKDF.Expand(HashAlgorithmName.SHA256, prk, okm, labeledInfo);
        return okm;
    }
}
