using AnyRemote.Core.Config;
using AnyRemote.Core.Diagnostics;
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
}
