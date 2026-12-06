using AnyRemote.Core.Adaptive;
using Xunit;

namespace AnyRemote.Tests;

public sealed class AbrControllerTests
{
    [Fact]
    public void AbrController_StepsDownResolutionOnSustainedLossAndRecovers()
    {
        var abr = new AbrController(2560, 1440, maxUserHeight: 1440, maxUserFps: 60, maxUserBitrateKbps: 16_000, autoAdapt: true);
        Assert.Equal(1440, abr.CurrentProfile.Height);
        Assert.Equal(2560, abr.CurrentProfile.Width);

        var t0 = DateTimeOffset.UtcNow;
        // Repeated severe congestion reduces bitrate immediately and steps down resolution after 3s
        StreamProfile prof = abr.CurrentProfile;
        for (int i = 0; i < 10; i++)
        {
            prof = abr.OnNetworkSample(new NetworkMetrics(7.5, 220, 18, t0.AddSeconds(i)));
        }

        Assert.True(prof.Height < 1440);
        Assert.True(prof.BitrateKbps < 14_000);

        // Sustained healthy network ramps bitrate and resolution back up
        var t1 = t0.AddSeconds(15);
        for (int i = 0; i < 30; i++)
        {
            prof = abr.OnNetworkSample(new NetworkMetrics(0.0, 12, 1.5, t1.AddSeconds(i)));
        }

        Assert.Equal(1440, prof.Height);
    }

    [Fact]
    public void AspectPreservingWidth_ProducesEvenDimensions()
    {
        int w = AbrController.ComputeAspectPreservingEvenWidth(3440, 1440, 1080);
        Assert.Equal(0, w % 2);
        Assert.Equal(2580, w);
    }

    [Fact]
    public void AbrController_PreservesNativeSub1080pHeightsWithoutDroppingTo720p()
    {
        var abr = new AbrController(1536, 960, maxUserHeight: 1080, maxUserFps: 60, maxUserBitrateKbps: 10_000, autoAdapt: true);
        Assert.Equal(960, abr.CurrentProfile.Height);
        Assert.Equal(1536, abr.CurrentProfile.Width);
    }
}
