using System.Text;
using AnyRemote.Core.Identity;
using AnyRemote.Core.Security;
using Xunit;

namespace AnyRemote.Tests;

public sealed class CryptoAndPairingTests
{
    [Fact]
    public void Ed25519SignAndVerify_DetectsTampering()
    {
        var id = DeviceIdentity.Generate("PC");
        Assert.StartsWith("PC-", id.DeviceId);
        Assert.Equal(12, id.DeviceId.Length);

        byte[] payload = "hello-anyremote"u8.ToArray();
        byte[] sig = id.Sign(payload);

        Assert.True(DeviceIdentity.Verify(id.Ed25519PublicKey, payload, sig));

        payload[0] ^= 0xFF;
        Assert.False(DeviceIdentity.Verify(id.Ed25519PublicKey, payload, sig));
    }

    [Fact]
    public void X25519SealedEnvelope_RoundTripAndAadCheck()
    {
        var host = DeviceIdentity.Generate("PC");
        var mob = DeviceIdentity.Generate("MOB");

        byte[] sdp = Encoding.UTF8.GetBytes("v=0\r\no=- 123 2 IN IP4 127.0.0.1\r\n");
        byte[] aad = "session-42"u8.ToArray();

        byte[] sealed1 = mob.SealEnvelope(host.X25519PublicKey, sdp, aad);
        byte[] sealed2 = mob.SealEnvelope(host.X25519PublicKey, sdp, aad);
        // Ephemeral HPKE produces distinct enc headers each call (forward secrecy)
        Assert.NotEqual(sealed1[..32], sealed2[..32]);

        byte[] opened = host.OpenEnvelope(mob.X25519PublicKey, sealed1, aad);
        Assert.Equal(sdp, opened);

        Assert.ThrowsAny<Exception>(() => host.OpenEnvelope(mob.X25519PublicKey, sealed1, "wrong-aad"u8));
    }

    [Fact]
    public void HpkeDhkem_MatchesRfc9180AppendixA2TestVector()
    {
        // Official IETF RFC 9180 Appendix A.2 DHKEM(X25519, HKDF-SHA256) Base Setup test vector
        byte[] skEm = Convert.FromHexString("f4ec9b33b792c372c1d2c2063507b684ef925b8c75a42dbcbf57d63ccd381600");
        byte[] pkEm = Convert.FromHexString("1afa08d3dec047a643885163f1180476fa7ddb54c6a8029ea33f95796bf2ac4a");
        byte[] pkRm = Convert.FromHexString("4310ee97d88cc1f088a5576c77ab0cf5c3ac797f3d95139c6c84b5429c59662a");
        byte[] expectedSharedSecret = Convert.FromHexString("0bbe78490412b4bbea4812666f7916932b828bba79942424abb65244930d69a7");

        byte[] actual = HpkeEnvelope.DeriveKemSharedSecret(skEm, pkEm, pkRm);
        Assert.Equal(expectedSharedSecret, actual);
    }

    [Fact]
    public void ReplayProtector_RejectsDuplicatesAndStaleTimestamps()
    {
        var protector = new ReplayProtector(TimeSpan.FromSeconds(60));
        var now = DateTimeOffset.UtcNow;

        Assert.True(protector.TryAccept("MOB-1234", "nonce-1", now.ToUnixTimeSeconds(), now));
        Assert.False(protector.TryAccept("MOB-1234", "nonce-1", now.ToUnixTimeSeconds(), now)); // Replay
        Assert.False(protector.TryAccept("MOB-1234", "nonce-2", now.AddSeconds(-65).ToUnixTimeSeconds(), now)); // Too old
        Assert.False(protector.TryAccept("MOB-1234", "nonce-3", now.AddSeconds(65).ToUnixTimeSeconds(), now)); // Too far future
        Assert.True(protector.TryAccept("MOB-1234", "nonce-4", now.ToUnixTimeSeconds(), now));
    }

    [Fact]
    public void DpapiTrustStore_PersistsIdentityAndRevocation()
    {
        string tmpDir = Path.Combine(Path.GetTempPath(), $"anyremote-test-{Guid.NewGuid():N}");
        string storePath = Path.Combine(tmpDir, "trust-store.dat");

        try
        {
            string expectedHostId;
            var mob = DeviceIdentity.Generate("MOB");

            var store1 = new DpapiTrustStore(storePath);
            expectedHostId = store1.HostIdentity.DeviceId;
            store1.AddOrUpdateTrustedDevice(new TrustedDevice
            {
                DeviceId = mob.DeviceId,
                DeviceName = "Pixel 9 Pro",
                Platform = "android",
                Ed25519PublicKeyBase64 = Convert.ToBase64String(mob.Ed25519PublicKey),
                X25519PublicKeyBase64 = Convert.ToBase64String(mob.X25519PublicKey)
            });

            var store2 = new DpapiTrustStore(storePath);
            Assert.Equal(expectedHostId, store2.HostIdentity.DeviceId);
            Assert.NotNull(store2.FindActiveDevice(mob.DeviceId));

            Assert.True(store2.RevokeDevice(mob.DeviceId));
            Assert.Null(store2.FindActiveDevice(mob.DeviceId));
        }
        finally
        {
            if (Directory.Exists(tmpDir))
                Directory.Delete(tmpDir, recursive: true);
        }
    }

    [Fact]
    public void PairingManager_EnforcesSingleUseAndValidatesSignature()
    {
        string tmpDir = Path.Combine(Path.GetTempPath(), $"anyremote-pair-{Guid.NewGuid():N}");
        try
        {
            var store = new DpapiTrustStore(Path.Combine(tmpDir, "store.dat"));
            var mgr = new PairingManager(store);
            var offer = mgr.CreatePairingOffer("Workstation", "wss://signal.example.com/ws");

            var mobile = DeviceIdentity.Generate("MOB");
            long ts = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            string signedPayload =
                $"pair-req|{offer.HostId}|{mobile.DeviceId}|" +
                $"{DeviceIdentity.ToBase64Url(mobile.X25519PublicKey)}|" +
                $"{offer.PairingSecretBase64Url}|{ts}";

            var req = new PairingRequest
            {
                ClientId = mobile.DeviceId,
                ClientName = "iPhone 16 Pro",
                Platform = "ios",
                ClientEd25519PublicKey = mobile.Ed25519PublicKey,
                ClientX25519PublicKey = mobile.X25519PublicKey,
                PairingSecretBase64Url = offer.PairingSecretBase64Url,
                Signature = mobile.Sign(Encoding.UTF8.GetBytes(signedPayload)),
                TimestampUnix = ts
            };

            var pending = mgr.ValidatePairingRequest(req);
            string expectedSas = PairingManager.ComputeShortAuthString(
                store.HostIdentity.Ed25519PublicKey,
                mobile.Ed25519PublicKey,
                Encoding.UTF8.GetBytes(offer.PairingSecretBase64Url));

            Assert.Equal(expectedSas, pending.ShortAuthString);

            var approved = mgr.ApprovePairing(pending);
            Assert.Equal(mobile.DeviceId, approved.DeviceId);

            // Single-use: second validation must fail
            Assert.Throws<InvalidOperationException>(() => mgr.ValidatePairingRequest(req));
        }
        finally
        {
            if (Directory.Exists(tmpDir))
                Directory.Delete(tmpDir, recursive: true);
        }
    }
}
