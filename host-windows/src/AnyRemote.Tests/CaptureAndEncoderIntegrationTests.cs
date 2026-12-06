using AnyRemote.Capture;
using AnyRemote.Core.Config;
using AnyRemote.Encoder;
using Vortice.Direct3D;
using Vortice.Direct3D11;
using Vortice.DXGI;
using Xunit;

namespace AnyRemote.Tests;

public sealed class CaptureAndEncoderIntegrationTests
{
    [Fact]
    public void MonitorEnumerator_DetectsAtLeastOneDisplay()
    {
        var monitors = MonitorEnumerator.GetMonitors();
        Assert.NotEmpty(monitors);
        var primary = MonitorEnumerator.GetPrimaryMonitor();
        Assert.True(primary.Width >= 640);
        Assert.True(primary.Height >= 480);
    }

    [Fact]
    public void EncoderDiscovery_FindsH264AndClassifiesBackends()
    {
        var encoders = EncoderDiscovery.EnumerateAvailableEncoders();
        Assert.Contains(encoders, e => e.Codec == VideoCodecKind.H264);
        Assert.Contains(encoders, e => e.Codec == VideoCodecKind.H264 && !e.IsHardware && e.Backend == EncoderVendorPreference.SoftwareMft);
    }

    [Fact]
    public void AmdHardwareAndSoftwareFallbackPaths_ProduceReal1080p60H264AnnexBNalUnits()
    {
        FeatureLevel[] levels = [FeatureLevel.Level_11_1, FeatureLevel.Level_11_0];
        D3D11.D3D11CreateDevice(
            null,
            DriverType.Hardware,
            DeviceCreationFlags.BgraSupport | DeviceCreationFlags.VideoSupport,
            levels,
            out ID3D11Device? device,
            out FeatureLevel _).CheckError();

        Assert.NotNull(device);
        using (device)
        {
            using (var mt = device.QueryInterface<ID3D11Multithread>())
            {
                mt.SetMultithreadProtected(true);
            }

            const int w = 1920;
            const int h = 1080;
            byte[] bgraPixels = CreatePatternBgra(w, h);
            var bgraDesc = new Texture2DDescription
            {
                Width = w,
                Height = h,
                MipLevels = 1,
                ArraySize = 1,
                Format = Format.B8G8R8A8_UNorm,
                SampleDescription = new SampleDescription(1, 0),
                Usage = ResourceUsage.Default,
                BindFlags = BindFlags.ShaderResource,
                CPUAccessFlags = CpuAccessFlags.None
            };

            using var bgraTex = CreateTextureWithData(device, bgraDesc, bgraPixels, w * 4);
            using var converter = new D3D11VideoConverter(device);

            // 1. Verify Hardware path (AMD AMF on this machine, or Auto HW if on another vendor GPU)
            var encoders = EncoderDiscovery.EnumerateAvailableEncoders();
            bool hasAmd = encoders.Any(e => e.Codec == VideoCodecKind.H264 && e.Backend == EncoderVendorPreference.AmdAmf);
            var hwTarget = hasAmd ? EncoderVendorPreference.AmdAmf : EncoderVendorPreference.Auto;

            using (var hwEncoder = HardwareVideoEncoder.CreateForBackend(device, VideoCodecKind.H264, hwTarget, w, h, 60, 8000))
            {
                if (hasAmd)
                {
                    Assert.True(hwEncoder.IsHardware);
                    Assert.Equal(EncoderVendorPreference.AmdAmf, hwEncoder.Backend);
                }
                VerifyProducesAnnexBFrames(converter, hwEncoder, bgraTex, w, h);
            }

            // 2. Separately verify Software MFT fallback path (CPU NV12 staging)
            using (var swEncoder = HardwareVideoEncoder.CreateForBackend(device, VideoCodecKind.H264, EncoderVendorPreference.SoftwareMft, w, h, 60, 8000))
            {
                Assert.False(swEncoder.IsHardware);
                Assert.Equal(EncoderVendorPreference.SoftwareMft, swEncoder.Backend);
                Assert.False(swEncoder.UsesD3D11ZeroCopyInput);
                VerifyProducesAnnexBFrames(converter, swEncoder, bgraTex, w, h);
            }

            // 3. Verify unpresent vendor backend cleanly throws when requested strictly, and CreateBest falls back cleanly
            if (!encoders.Any(e => e.Codec == VideoCodecKind.H264 && e.Backend == EncoderVendorPreference.NvidiaNvenc))
            {
                Assert.Throws<NotSupportedException>(() =>
                    HardwareVideoEncoder.CreateForBackend(device, VideoCodecKind.H264, EncoderVendorPreference.NvidiaNvenc, w, h, 60, 8000));

                using var fallback = HardwareVideoEncoder.CreateBest(device, preferHevc: false, w, h, 60, 8000, EncoderVendorPreference.NvidiaNvenc);
                Assert.NotNull(fallback.EncoderName);
            }
        }
    }

    [Fact]
    public void ScreenCapturerFactory_CreatesAndDisposesCapturerCleanly()
    {
        var primary = MonitorEnumerator.GetPrimaryMonitor();
        using var capturer = ScreenCapturerFactory.CreateBest(primary, targetFps: 60);
        Assert.NotNull(capturer.D3D11Device);
        Assert.Equal(primary.Width, capturer.NativeWidth);
        Assert.Equal(primary.Height, capturer.NativeHeight);
    }

    private static void VerifyProducesAnnexBFrames(
        D3D11VideoConverter converter,
        HardwareVideoEncoder encoder,
        ID3D11Texture2D bgraTex,
        int w,
        int h)
    {
        var allEncoded = new List<EncodedFrame>();
        for (int f = 0; f < 5; f++)
        {
            if (f == 0) encoder.RequestKeyframe();
            var nv12Tex = converter.ConvertBgraToNv12(bgraTex, w, h);
            allEncoded.AddRange(encoder.EncodeNv12Texture(nv12Tex));
        }

        Assert.NotEmpty(allEncoded);
        byte[] first = allEncoded[0].AnnexBNalBytes;
        Assert.True(first.Length > 16);
        bool hasAnnexBStart = (first[0] == 0 && first[1] == 0 && first[2] == 0 && first[3] == 1) ||
                              (first[0] == 0 && first[1] == 0 && first[2] == 1);
        Assert.True(hasAnnexBStart);
    }

    private static byte[] CreatePatternBgra(int w, int h)
    {
        byte[] bgraPixels = new byte[w * h * 4];
        for (int y = 0; y < h; y++)
        {
            for (int x = 0; x < w; x++)
            {
                int idx = (y * w + x) * 4;
                bgraPixels[idx + 0] = (byte)(x & 0xFF);
                bgraPixels[idx + 1] = (byte)(y & 0xFF);
                bgraPixels[idx + 2] = 180;
                bgraPixels[idx + 3] = 255;
            }
        }
        return bgraPixels;
    }

    private static unsafe ID3D11Texture2D CreateTextureWithData(ID3D11Device device, Texture2DDescription desc, byte[] data, uint rowPitch)
    {
        fixed (byte* ptr = data)
        {
            return device.CreateTexture2D(desc, new SubresourceData((IntPtr)ptr, rowPitch));
        }
    }
}
