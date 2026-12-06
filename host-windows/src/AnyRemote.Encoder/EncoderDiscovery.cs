using AnyRemote.Core.Config;
using AnyRemote.Core.Diagnostics;
using Vortice;
using Vortice.MediaFoundation;

namespace AnyRemote.Encoder;

public static class EncoderDiscovery
{
    private static int _mfInitialized;

    public static readonly Guid Nv12Guid = VideoFormatGuids.FromFourCC(new FourCC("NV12"));
    public static readonly Guid H264Guid = VideoFormatGuids.FromFourCC(new FourCC("H264"));
    public static readonly Guid HevcGuid = VideoFormatGuids.FromFourCC(new FourCC("HEVC"));

    public static void EnsureMediaFoundationInitialized()
    {
        if (Interlocked.Exchange(ref _mfInitialized, 1) == 0)
        {
            MediaFactory.MFStartup(true).CheckError();
            DiagnosticsLogger.Info(DiagnosticsCategory.Encoder, "Media Foundation initialized.");
        }
    }

    public static IReadOnlyList<EncoderDescriptor> EnumerateAvailableEncoders()
    {
        EnsureMediaFoundationInitialized();
        var results = new List<EncoderDescriptor>();

        EnumForCodec(VideoCodecKind.Hevc, HevcGuid, hardwareOnly: true, results);
        EnumForCodec(VideoCodecKind.H264, H264Guid, hardwareOnly: true, results);
        EnumForCodec(VideoCodecKind.H264, H264Guid, hardwareOnly: false, results);

        return results;
    }

    public static EncoderVendorPreference ClassifyBackend(string friendlyName, bool isHardware)
    {
        if (!isHardware)
            return EncoderVendorPreference.SoftwareMft;

        string n = friendlyName.ToUpperInvariant();
        if (n.Contains("NVIDIA") || n.Contains("NVENC"))
            return EncoderVendorPreference.NvidiaNvenc;
        if (n.Contains("AMD") || n.Contains("AMF"))
            return EncoderVendorPreference.AmdAmf;
        if (n.Contains("INTEL") || n.Contains("QSV") || n.Contains("QUICKSYNC"))
            return EncoderVendorPreference.IntelQsv;
        if (n.Contains("DX12") || n.Contains("MICROSOFT"))
            return EncoderVendorPreference.MicrosoftDx12;

        return EncoderVendorPreference.Auto;
    }

    private static void EnumForCodec(
        VideoCodecKind codec,
        Guid outputSubtype,
        bool hardwareOnly,
        List<EncoderDescriptor> results)
    {
        var outputInfo = new RegisterTypeInfo
        {
            GuidMajorType = MediaTypeGuids.Video,
            GuidSubtype = outputSubtype
        };

        EnumFlag flags = hardwareOnly
            ? EnumFlag.EnumFlagHardware | EnumFlag.EnumFlagAsyncmft | EnumFlag.EnumFlagSyncmft | EnumFlag.EnumFlagSortandfilter
            : EnumFlag.EnumFlagSyncmft | EnumFlag.EnumFlagSortandfilter;

        using var activates = MediaFactory.MFTEnumEx(
            TransformCategoryGuids.VideoEncoder,
            (uint)flags,
            null,
            outputInfo);

        foreach (var activate in activates)
        {
            string name = TryGetFriendlyName(activate) ?? $"{codec} Encoder";
            uint mftFlags = TryGetUInt32(activate, TransformAttributeKeys.TransformFlagsAttribute);
            bool isHw = hardwareOnly || (mftFlags & (uint)EnumFlag.EnumFlagHardware) != 0;
            bool isAsync = (mftFlags & (uint)EnumFlag.EnumFlagAsyncmft) != 0;

            if (!hardwareOnly && isHw) continue;

            results.Add(new EncoderDescriptor(name, codec, isHw, isAsync, Backend: ClassifyBackend(name, isHw)));
        }
    }

    internal static IMFTransform? ActivateTransformForBackend(
        VideoCodecKind codec,
        EncoderVendorPreference requestedBackend,
        out bool isHardware,
        out bool isAsync,
        out string friendlyName,
        out EncoderVendorPreference actualBackend)
    {
        EnsureMediaFoundationInitialized();
        Guid outSub = codec == VideoCodecKind.Hevc ? HevcGuid : H264Guid;

        // Build candidate search order: exact requested backend first, then fallback priority when Auto
        EncoderVendorPreference[] searchOrder = requestedBackend switch
        {
            EncoderVendorPreference.Auto =>
            [
                EncoderVendorPreference.NvidiaNvenc,
                EncoderVendorPreference.AmdAmf,
                EncoderVendorPreference.IntelQsv,
                EncoderVendorPreference.MicrosoftDx12,
                EncoderVendorPreference.SoftwareMft
            ],
            _ => [requestedBackend]
        };

        foreach (var backendTarget in searchOrder)
        {
            if (codec == VideoCodecKind.Hevc && backendTarget == EncoderVendorPreference.SoftwareMft)
                continue;

            bool hwOnly = backendTarget != EncoderVendorPreference.SoftwareMft;
            var outputInfo = new RegisterTypeInfo
            {
                GuidMajorType = MediaTypeGuids.Video,
                GuidSubtype = outSub
            };

            EnumFlag flags = hwOnly
                ? EnumFlag.EnumFlagHardware | EnumFlag.EnumFlagAsyncmft | EnumFlag.EnumFlagSyncmft | EnumFlag.EnumFlagSortandfilter
                : EnumFlag.EnumFlagSyncmft | EnumFlag.EnumFlagSortandfilter;

            using var activates = MediaFactory.MFTEnumEx(
                TransformCategoryGuids.VideoEncoder,
                (uint)flags,
                null,
                outputInfo);

            foreach (var activate in activates)
            {
                string name = TryGetFriendlyName(activate) ?? $"{codec} Encoder";
                uint mftFlags = TryGetUInt32(activate, TransformAttributeKeys.TransformFlagsAttribute);
                bool isHw = hwOnly || (mftFlags & (uint)EnumFlag.EnumFlagHardware) != 0;
                if (!hwOnly && isHw) continue;

                var classified = ClassifyBackend(name, isHw);
                if (classified != backendTarget &&
                    !(requestedBackend == EncoderVendorPreference.Auto && backendTarget == EncoderVendorPreference.MicrosoftDx12 && isHw))
                {
                    continue;
                }

                try
                {
                    isHardware = isHw;
                    isAsync = (mftFlags & (uint)EnumFlag.EnumFlagAsyncmft) != 0;
                    friendlyName = name;
                    actualBackend = classified;
                    return activate.ActivateObject<IMFTransform>();
                }
                catch (Exception ex)
                {
                    DiagnosticsLogger.Warning(DiagnosticsCategory.Encoder, $"Failed activating MFT '{name}' ({classified}): {ex.Message}");
                }
            }
        }

        isHardware = false;
        isAsync = false;
        friendlyName = string.Empty;
        actualBackend = EncoderVendorPreference.SoftwareMft;
        return null;
    }

    private static string? TryGetFriendlyName(IMFAttributes attrs)
    {
        try
        {
            return attrs.GetString(TransformAttributeKeys.MftFriendlyNameAttribute);
        }
        catch
        {
            return null;
        }
    }

    private static uint TryGetUInt32(IMFAttributes attrs, Guid key)
    {
        try
        {
            return attrs.GetUInt32(key);
        }
        catch
        {
            return 0;
        }
    }
}
