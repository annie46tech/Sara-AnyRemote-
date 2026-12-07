using System.Net;
using System.Net.Sockets;
using AnyRemote.Core.Config;
using AnyRemote.Core.Diagnostics;
using AnyRemote.Core.Security;
using AnyRemote.Network.Discovery;
using AnyRemote.Network.Session;
using Xunit;

namespace AnyRemote.Tests;

public sealed class DiagnosticsAndSettingsTests
{
    [Fact]
    public void HostSettings_DefaultsAlignWith1080p60H264Target()
    {
        var s = new HostSettings();
        Assert.Equal(1080, s.MaxResolutionHeight);
        Assert.Equal(60, s.TargetFps);
        Assert.Equal(PreferredVideoCodec.H264, s.PreferredCodec);
        Assert.Equal(EncoderVendorPreference.Auto, s.PreferredEncoderBackend);
        Assert.Equal(-1, s.SelectedMonitorIndex);
        Assert.True(s.CaptureCursor);
        Assert.True(s.AllowRemoteInput);
        Assert.Equal(0, s.IdleTimeoutMinutes);
    }

    [Fact]
    public void HostSettings_RoundTripsDisplayViewOnlyCursorAndIdleSettings()
    {
        string tmpFile = Path.Combine(Path.GetTempPath(), $"anyremote-settings-{Guid.NewGuid():N}.json");
        try
        {
            var saved = new HostSettings
            {
                DeviceName = "STUDIO-PC",
                SelectedMonitorIndex = 1,
                MaxBitrateKbps = 16_000,
                CaptureCursor = false,
                AllowRemoteInput = false,
                IdleTimeoutMinutes = 15,
                ConnectivityMode = ConnectivityEnvironment.LocalDev
            };
            saved.Save(tmpFile);

            var loaded = HostSettings.Load(tmpFile);
            Assert.Equal("STUDIO-PC", loaded.DeviceName);
            Assert.Equal(1, loaded.SelectedMonitorIndex);
            Assert.Equal(16_000, loaded.MaxBitrateKbps);
            Assert.False(loaded.CaptureCursor);
            Assert.False(loaded.AllowRemoteInput);
            Assert.Equal(15, loaded.IdleTimeoutMinutes);
            Assert.Equal(ConnectivityEnvironment.LocalDev, loaded.ConnectivityMode);
        }
        finally
        {
            if (File.Exists(tmpFile))
                File.Delete(tmpFile);
        }
    }

    [Fact]
    public void DiagnosticsLogger_RecordsAndWritesFileSink()
    {
        string tmpDir = Path.Combine(Path.GetTempPath(), $"anyremote-log-{Guid.NewGuid():N}");
        string logPath = Path.Combine(tmpDir, "host.log");
        try
        {
            DiagnosticsLogger.EnableDefaultFileSink(logPath);
            DiagnosticsLogger.Info(DiagnosticsCategory.Encoder, "Test encoder entry", "1080p60");
            DiagnosticsLogger.Warning(DiagnosticsCategory.Input, "Test input UIPI warning");

            var entries = DiagnosticsLogger.GetRecentEntries(DiagnosticsCategory.Encoder);
            Assert.Contains(entries, e => e.Message == "Test encoder entry");

            string text = File.ReadAllText(logPath);
            Assert.Contains("Test encoder entry", text);
            Assert.Contains("Test input UIPI warning", text);
        }
        finally
        {
            if (Directory.Exists(tmpDir))
                Directory.Delete(tmpDir, recursive: true);
        }
    }

    [Fact]
    public void MdnsAdvertiser_DiscoversValidNonLoopbackIpv4Addresses()
    {
        var ips = MdnsAdvertiser.GetLocalIpv4Addresses();
        foreach (IPAddress ip in ips)
        {
            Assert.Equal(AddressFamily.InterNetwork, ip.AddressFamily);
            Assert.False(IPAddress.IsLoopback(ip));
        }

        IPAddress? primary = MdnsAdvertiser.GetPrimaryLanIpv4();
        if (ips.Count > 0)
        {
            Assert.Equal(ips[0], primary);
        }
    }

    [Fact]
    public void HostSessionCoordinator_RespectsPerDeviceAlwaysTrustFlag()
    {
        var strictGlobalSettings = new HostSettings { RequireSessionConfirmation = true };
        var relaxedGlobalSettings = new HostSettings { RequireSessionConfirmation = false };

        var trustedMobile = new TrustedDevice
        {
            DeviceId = "MOB-1111-2222",
            DeviceName = "Galaxy A16",
            Platform = "android",
            Ed25519PublicKeyBase64 = "AA==",
            X25519PublicKeyBase64 = "AA==",
            AlwaysTrust = true,
            RequireApprovalPerSession = false
        };

        var perSessionPromptDevice = new TrustedDevice
        {
            DeviceId = "MOB-3333-4444",
            DeviceName = "Temp Device",
            Platform = "android",
            Ed25519PublicKeyBase64 = "AA==",
            X25519PublicKeyBase64 = "AA==",
            AlwaysTrust = false,
            RequireApprovalPerSession = true
        };

        var legacyDevice = new TrustedDevice
        {
            DeviceId = "MOB-5555-6666",
            DeviceName = "Older Paired",
            Platform = "android",
            Ed25519PublicKeyBase64 = "AA==",
            X25519PublicKeyBase64 = "AA==",
            AlwaysTrust = false,
            RequireApprovalPerSession = false
        };

        Assert.False(HostSessionCoordinator.ShouldPromptForSession(trustedMobile, strictGlobalSettings));
        Assert.True(HostSessionCoordinator.ShouldPromptForSession(perSessionPromptDevice, relaxedGlobalSettings));
        Assert.True(HostSessionCoordinator.ShouldPromptForSession(legacyDevice, strictGlobalSettings));
        Assert.False(HostSessionCoordinator.ShouldPromptForSession(legacyDevice, relaxedGlobalSettings));
    }
}
