using System.Runtime.InteropServices;
using AnyRemote.Core.Config;

namespace AnyRemote.Encoder;

public enum VideoCodecKind
{
    H264,
    Hevc
}

public sealed record EncoderDescriptor(
    string FriendlyName,
    VideoCodecKind Codec,
    bool IsHardware,
    bool IsAsync,
    Guid? Clsid = null,
    EncoderVendorPreference Backend = EncoderVendorPreference.Auto);

public sealed record EncodedFrame(
    byte[] AnnexBNalBytes,
    long Timestamp100Ns,
    bool IsKeyframe,
    VideoCodecKind Codec,
    bool IsHardware,
    int EncodeTimeMicroseconds);

internal static class CodecApiGuids
{
    public static readonly Guid ICodecApiIid = new("901DB4C7-31CE-41A2-85DC-8FA0BF41B8DA");

    public static readonly Guid AVLowLatencyMode = new("9C27891A-ED7A-40E1-88E8-B22727A024EE");
    public static readonly Guid AVEncCommonRateControlMode = new("1C0608E9-370C-4710-8A58-CB6181C42423");
    public static readonly Guid AVEncCommonMeanBitRate = new("F7222374-2144-4815-B550-A37F8E12EE52");
    public static readonly Guid AVEncCommonMaxBitRate = new("9651EAE4-39B9-4EBF-85EF-D7F444EC7465");
    public static readonly Guid AVEncMPVDefaultBPictureCount = new("8D390AAC-DC5C-4200-B57F-814D04BABAB2");
    public static readonly Guid AVEncVideoForceKeyFrame = new("398C1B98-8353-475A-9EF2-8F265D260345");
    public static readonly Guid AVEncH264CABACEnable = new("EE6CAD62-D305-4248-A50E-E1B255F7CAFD");
    public static readonly Guid MFSampleExtensionCleanPoint = new("9CDF01D8-A0F0-43BA-B077-EAA06CBD728A");

    public const uint RateControlLowDelayVbr = 3;

    [ComImport]
    [Guid("901DB4C7-31CE-41A2-85DC-8FA0BF41B8DA")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICodecAPI
    {
        [PreserveSig]
        int IsSupported(in Guid api);

        [PreserveSig]
        int IsModifiable(in Guid api);

        [PreserveSig]
        int GetParameterRange(in Guid api, out PropVariant valueMin, out PropVariant valueMax, out PropVariant steppingDelta);

        [PreserveSig]
        int GetParameterValues(in Guid api, out IntPtr values, out uint valuesCount);

        [PreserveSig]
        int GetDefaultValue(in Guid api, out PropVariant value);

        [PreserveSig]
        int GetValue(in Guid api, out PropVariant value);

        [PreserveSig]
        int SetValue(in Guid api, in PropVariant value);

        [PreserveSig]
        int RegisterForEvent(in Guid api, IntPtr userData);

        [PreserveSig]
        int UnregisterForEvent(in Guid api);

        [PreserveSig]
        int SetAllDefaults();

        [PreserveSig]
        int SetValueWithNotify(in Guid api, in PropVariant value, out IntPtr changedParam, out uint changedParamCount);

        [PreserveSig]
        int SetAllDefaultsWithNotify(out IntPtr changedParam, out uint changedParamCount);

        [PreserveSig]
        int GetAllSettings(IntPtr pStream);

        [PreserveSig]
        int SetAllSettings(IntPtr pStream);

        [PreserveSig]
        int SetAllSettingsWithNotify(IntPtr pStream, out IntPtr changedParam, out uint changedParamCount);
    }

    [StructLayout(LayoutKind.Explicit, Size = 24)]
    internal struct PropVariant
    {
        [FieldOffset(0)] public ushort vt;
        [FieldOffset(8)] public uint ulVal;
        [FieldOffset(8)] public short boolVal;

        public static PropVariant FromUInt32(uint value) => new() { vt = 19 /* VT_UI4 */, ulVal = value };
        public static PropVariant FromBool(bool value) => new() { vt = 11 /* VT_BOOL */, boolVal = value ? (short)-1 : (short)0 };
    }
}
