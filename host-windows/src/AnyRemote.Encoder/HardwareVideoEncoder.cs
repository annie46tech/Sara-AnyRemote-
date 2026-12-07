using System.Diagnostics;
using System.Runtime.InteropServices;
using AnyRemote.Core.Config;
using AnyRemote.Core.Diagnostics;
using Vortice.Direct3D11;
using Vortice.DXGI;
using Vortice.MediaFoundation;

namespace AnyRemote.Encoder;

/// <summary>
/// Media Foundation H.264/HEVC video encoder supporting AMD AMF (verified), NVIDIA NVENC,
/// Intel Quick Sync, Microsoft DX12 AVC, and Software H.264 MFT fallback paths.
/// </summary>
public sealed class HardwareVideoEncoder : IDisposable
{
    private const uint H264ProfileConstrainedBaseline = 66;
    private const uint H264Level42 = 42; // Supports 1080p @ 60 FPS

    private readonly ID3D11Device _d3dDevice;
    private readonly EncoderVendorPreference _requestedBackend;
    private readonly Lock _gate = new();

    private IMFTransform? _transform;
    private IMFMediaEventGenerator? _eventGenerator;
    private IMFDXGIDeviceManager? _dxgiDeviceManager;
    private CodecApiInteropAccessor? _codecApi;
    private ID3D11Texture2D? _cpuStagingNv12;

    private int _width;
    private int _height;
    private int _fps;
    private int _bitrateKbps;
    private bool _usesD3D11Samples;
    private bool _providesOutputSamples;
    private int _outputBufferBytes;
    private long _frameCount;
    private bool _disposed;

    public VideoCodecKind Codec { get; }
    public EncoderVendorPreference Backend { get; private set; }
    public bool IsHardware { get; private set; }
    public bool IsAsync { get; private set; }
    public bool UsesD3D11ZeroCopyInput => _usesD3D11Samples;
    public string EncoderName { get; private set; } = string.Empty;

    public HardwareVideoEncoder(
        ID3D11Device d3dDevice,
        VideoCodecKind codec,
        int width,
        int height,
        int fps,
        int bitrateKbps,
        EncoderVendorPreference requestedBackend = EncoderVendorPreference.Auto)
    {
        _d3dDevice = d3dDevice;
        Codec = codec;
        _requestedBackend = requestedBackend;
        Configure(width, height, fps, bitrateKbps);
    }

    /// <summary>
    /// Creates an encoder strictly for the specified backend (e.g., NvidiaNvenc, AmdAmf, IntelQsv, SoftwareMft)
    /// without silent fallback, allowing isolated backend verification.
    /// </summary>
    public static HardwareVideoEncoder CreateForBackend(
        ID3D11Device d3dDevice,
        VideoCodecKind codec,
        EncoderVendorPreference backend,
        int width,
        int height,
        int fps,
        int bitrateKbps)
        => new(d3dDevice, codec, width, height, fps, bitrateKbps, backend);

    /// <summary>
    /// Creates the highest-priority available encoder across hardware and software fallback paths.
    /// </summary>
    public static HardwareVideoEncoder CreateBest(
        ID3D11Device d3dDevice,
        bool preferHevc,
        int width,
        int height,
        int fps,
        int bitrateKbps,
        EncoderVendorPreference preferredBackend = EncoderVendorPreference.Auto)
    {
        if (preferHevc)
        {
            try
            {
                var hevc = new HardwareVideoEncoder(d3dDevice, VideoCodecKind.Hevc, width, height, fps, bitrateKbps, preferredBackend);
                if (hevc.IsHardware)
                    return hevc;
                hevc.Dispose();
            }
            catch (Exception ex)
            {
                DiagnosticsLogger.Warning(DiagnosticsCategory.Encoder, $"HEVC hardware initialization skipped, falling back to H.264: {ex.Message}");
            }
        }

        if (preferredBackend != EncoderVendorPreference.Auto)
        {
            try
            {
                return new HardwareVideoEncoder(d3dDevice, VideoCodecKind.H264, width, height, fps, bitrateKbps, preferredBackend);
            }
            catch (Exception ex)
            {
                DiagnosticsLogger.Warning(DiagnosticsCategory.Encoder, $"Requested backend {preferredBackend} failed ({ex.Message}); falling back to Auto.");
            }
        }

        return new HardwareVideoEncoder(d3dDevice, VideoCodecKind.H264, width, height, fps, bitrateKbps, EncoderVendorPreference.Auto);
    }

    public void Configure(int width, int height, int fps, int bitrateKbps)
    {
        lock (_gate)
        {
            ObjectDisposedException.ThrowIf(_disposed, this);

            width = Math.Max(64, width & ~1);
            height = Math.Max(64, height & ~1);
            fps = Math.Clamp(fps, 10, 120);
            bitrateKbps = Math.Clamp(bitrateKbps, 300, 60_000);

            if (_transform is not null && _width == width && _height == height && _fps == fps)
            {
                if (_bitrateKbps != bitrateKbps)
                    SetBitrate(bitrateKbps);
                return;
            }

            TearDownTransform();

            _width = width;
            _height = height;
            _fps = fps;
            _bitrateKbps = bitrateKbps;

            _transform = EncoderDiscovery.ActivateTransformForBackend(
                    Codec,
                    _requestedBackend,
                    out bool isHw,
                    out bool isAsyncFlag,
                    out string name,
                    out var actualBackend)
                ?? throw new NotSupportedException($"No Media Foundation {Codec} encoder available for backend {_requestedBackend}.");

            IsHardware = isHw;
            EncoderName = name;
            Backend = actualBackend;

            bool actualAsync = isAsyncFlag;
            using (var attrs = _transform.Attributes)
            {
                try
                {
                    if (attrs.GetUInt32(TransformAttributeKeys.TransformAsync) != 0)
                        actualAsync = true;
                }
                catch { }

                if (actualAsync)
                {
                    attrs.Set(TransformAttributeKeys.TransformAsyncUnlock, 1u);
                }
            }

            IsAsync = actualAsync;
            if (IsAsync)
            {
                _eventGenerator = _transform.QueryInterface<IMFMediaEventGenerator>();
            }

            // Bind D3D11 device manager if supported
            _usesD3D11Samples = false;
            try
            {
                using var attrs = _transform.Attributes;
                bool d3d11Aware = false;
                try { d3d11Aware = attrs.GetUInt32(TransformAttributeKeys.D3D11Aware) != 0; } catch { }

                if (d3d11Aware)
                {
                    _dxgiDeviceManager = MediaFactory.MFCreateDXGIDeviceManager();
                    _dxgiDeviceManager.ResetDevice(_d3dDevice).CheckError();
                    _transform.ProcessMessage(TMessageType.MessageSetD3DManager, (nuint)_dxgiDeviceManager.NativePointer);
                    _usesD3D11Samples = true;
                }
            }
            catch (Exception ex)
            {
                DiagnosticsLogger.Warning(DiagnosticsCategory.Encoder, $"D3D11 surface binding unavailable on '{EncoderName}', using CPU NV12 staging: {ex.Message}");
                _usesD3D11Samples = false;
                _dxgiDeviceManager?.Dispose();
                _dxgiDeviceManager = null;
            }

            ConfigureCodecApi(_transform, bitrateKbps);
            SetOutputTypeWithProfileFallback(_transform, width, height, fps, bitrateKbps);

            using var inType = MediaFactory.MFCreateMediaType();
            inType.Set(MediaTypeAttributeKeys.MajorType, MediaTypeGuids.Video);
            inType.Set(MediaTypeAttributeKeys.Subtype, EncoderDiscovery.Nv12Guid);
            inType.Set(MediaTypeAttributeKeys.InterlaceMode, (uint)VideoInterlaceMode.Progressive);
            inType.Set(MediaTypeAttributeKeys.FrameSize, PackUInt32Pair((uint)width, (uint)height));
            inType.Set(MediaTypeAttributeKeys.FrameRate, PackUInt32Pair((uint)fps, 1));
            _transform.SetInputType(0, inType, 0);

            var outInfo = _transform.GetOutputStreamInfo(0);
            _providesOutputSamples = ((OutputStreamInfoFlags)outInfo.Flags).HasFlag(OutputStreamInfoFlags.OutputStreamProvidesSamples);
            _outputBufferBytes = Math.Max(256 * 1024, outInfo.Size);

            _transform.ProcessMessage(TMessageType.MessageNotifyBeginStreaming, nuint.Zero);
            _transform.ProcessMessage(TMessageType.MessageNotifyStartOfStream, nuint.Zero);
            _frameCount = 0;

            DiagnosticsLogger.Info(
                DiagnosticsCategory.Encoder,
                $"Configured {Codec} encoder '{EncoderName}' ({Backend})",
                $"{width}x{height}@{fps}fps {bitrateKbps}kbps | HW={IsHardware} | Async={IsAsync} | D3D11Input={_usesD3D11Samples}");
        }
    }

    private void SetOutputTypeWithProfileFallback(IMFTransform mft, int width, int height, int fps, int bitrateKbps)
    {
        if (Codec == VideoCodecKind.H264)
        {
            try
            {
                using var profiledType = CreateBaseOutputMediaType(width, height, fps, bitrateKbps);
                profiledType.Set(MediaTypeAttributeKeys.Mpeg2Profile, H264ProfileConstrainedBaseline);
                profiledType.Set(MediaTypeAttributeKeys.Mpeg2Level, H264Level42);
                mft.SetOutputType(0, profiledType, 0);
                return;
            }
            catch (Exception ex)
            {
                DiagnosticsLogger.Debug(DiagnosticsCategory.Encoder, $"MFT '{EncoderName}' rejected explicit Baseline L4.2 profile, using driver default: {ex.Message}");
            }
        }

        using var outType = CreateBaseOutputMediaType(width, height, fps, bitrateKbps);
        mft.SetOutputType(0, outType, 0);
    }

    private IMFMediaType CreateBaseOutputMediaType(int width, int height, int fps, int bitrateKbps)
    {
        var outType = MediaFactory.MFCreateMediaType();
        outType.Set(MediaTypeAttributeKeys.MajorType, MediaTypeGuids.Video);
        outType.Set(MediaTypeAttributeKeys.Subtype, Codec == VideoCodecKind.Hevc ? EncoderDiscovery.HevcGuid : EncoderDiscovery.H264Guid);
        outType.Set(MediaTypeAttributeKeys.AvgBitrate, (uint)(bitrateKbps * 1000));
        outType.Set(MediaTypeAttributeKeys.InterlaceMode, (uint)VideoInterlaceMode.Progressive);
        outType.Set(MediaTypeAttributeKeys.FrameSize, PackUInt32Pair((uint)width, (uint)height));
        outType.Set(MediaTypeAttributeKeys.FrameRate, PackUInt32Pair((uint)fps, 1));
        return outType;
    }

    public void SetBitrate(int bitrateKbps)
    {
        lock (_gate)
        {
            _bitrateKbps = Math.Clamp(bitrateKbps, 300, 60_000);
            _codecApi?.TrySetUInt32(CodecApiGuids.AVEncCommonMeanBitRate, (uint)(_bitrateKbps * 1000));
            _codecApi?.TrySetUInt32(CodecApiGuids.AVEncCommonMaxBitRate, (uint)(_bitrateKbps * 1300));
        }
    }

    public void RequestKeyframe()
    {
        lock (_gate)
        {
            _codecApi?.TrySetUInt32(CodecApiGuids.AVEncVideoForceKeyFrame, 1);
        }
    }

    public IReadOnlyList<EncodedFrame> EncodeNv12Texture(ID3D11Texture2D nv12Texture)
    {
        lock (_gate)
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            if (_transform is null)
                throw new InvalidOperationException("Encoder is not configured.");

            long startTs = Stopwatch.GetTimestamp();
            long duration100Ns = 10_000_000L / _fps;
            long sampleTime = _frameCount++ * duration100Ns;

            using var sample = MediaFactory.MFCreateSample();
            sample.SampleTime = sampleTime;
            sample.SampleDuration = duration100Ns;

            using IMFMediaBuffer buffer = _usesD3D11Samples
                ? MediaFactory.MFCreateDXGISurfaceBuffer(typeof(ID3D11Texture2D).GUID, nv12Texture, 0, false)
                : CreateCpuNv12BufferFromTexture(nv12Texture);

            sample.AddBuffer(buffer);

            return IsAsync
                ? EncodeAsyncTransform(sample, sampleTime, startTs)
                : EncodeSyncTransform(sample, sampleTime, startTs);
        }
    }

    private List<EncodedFrame> EncodeSyncTransform(IMFSample inputSample, long sampleTime, long startTs)
    {
        _transform!.ProcessInput(0, inputSample, 0);
        var output = new List<EncodedFrame>(1);

        while (true)
        {
            var frame = TryPullOutput(sampleTime, startTs, out bool needMoreInput);
            if (frame is not null)
                output.Add(frame);
            if (needMoreInput)
                break;
        }

        return output;
    }

    private List<EncodedFrame> EncodeAsyncTransform(IMFSample inputSample, long sampleTime, long startTs)
    {
        var output = new List<EncodedFrame>(1);
        bool inputFed = false;

        for (int iter = 0; iter < 64; iter++)
        {
            using var ev = _eventGenerator!.GetEvent(0);
            var evType = ev.EventType;

            if (evType == MediaEventTypes.TransformNeedInput && !inputFed)
            {
                _transform!.ProcessInput(0, inputSample, 0);
                inputFed = true;
            }
            else if (evType == MediaEventTypes.TransformHaveOutput)
            {
                var frame = TryPullOutput(sampleTime, startTs, out _);
                if (frame is not null)
                {
                    output.Add(frame);
                    break;
                }
            }
            else if (evType == MediaEventTypes.TransformNeedInput && inputFed)
            {
                break;
            }
        }

        return output;
    }

    private EncodedFrame? TryPullOutput(long fallbackTime, long startTs, out bool needMoreInput)
    {
        needMoreInput = false;

        IMFSample? callerSample = null;
        IMFMediaBuffer? callerBuf = null;

        if (!_providesOutputSamples)
        {
            callerSample = MediaFactory.MFCreateSample();
            callerBuf = MediaFactory.MFCreateMemoryBuffer(_outputBufferBytes);
            callerSample.AddBuffer(callerBuf);
        }

        try
        {
            var outData = new OutputDataBuffer
            {
                StreamID = 0,
                Sample = callerSample
            };

            var res = _transform!.ProcessOutput(ProcessOutputFlags.None, 1, ref outData, out _);
            const int mfENeedMoreInput = unchecked((int)0xC00D6D72);

            if (res.Code == mfENeedMoreInput || res.Failure)
            {
                needMoreInput = true;
                return null;
            }

            using var outSample = outData.Sample;
            if (outSample is null)
            {
                needMoreInput = true;
                return null;
            }

            bool isKey = false;
            try { isKey = outSample.GetUInt32(CodecApiGuids.MFSampleExtensionCleanPoint) != 0; } catch { }

            using var contiguous = outSample.ConvertToContiguousBuffer();
            contiguous.Lock(out IntPtr dataPtr, out _, out int currentLen);
            byte[] bytes = new byte[currentLen];
            if (currentLen > 0)
                Marshal.Copy(dataPtr, bytes, 0, currentLen);
            contiguous.Unlock();

            if (!isKey && ContainsKeyNal(bytes, Codec))
                isKey = true;

            int encodeUs = (int)((Stopwatch.GetTimestamp() - startTs) * 1_000_000L / Stopwatch.Frequency);
            return new EncodedFrame(bytes, fallbackTime, isKey, Codec, IsHardware, Math.Max(1, encodeUs));
        }
        finally
        {
            callerBuf?.Dispose();
            if (!_providesOutputSamples && callerSample is not null)
                callerSample.Dispose();
        }
    }

    private IMFMediaBuffer CreateCpuNv12BufferFromTexture(ID3D11Texture2D nv12Texture)
    {
        var desc = nv12Texture.Description;
        if (_cpuStagingNv12 is null ||
            _cpuStagingNv12.Description.Width != desc.Width ||
            _cpuStagingNv12.Description.Height != desc.Height)
        {
            _cpuStagingNv12?.Dispose();
            var stagingDesc = new Texture2DDescription
            {
                Width = desc.Width,
                Height = desc.Height,
                MipLevels = 1,
                ArraySize = 1,
                Format = Format.NV12,
                SampleDescription = new SampleDescription(1, 0),
                Usage = ResourceUsage.Staging,
                BindFlags = BindFlags.None,
                CPUAccessFlags = CpuAccessFlags.Read
            };
            _cpuStagingNv12 = _d3dDevice.CreateTexture2D(stagingDesc);
        }

        var ctx = _d3dDevice.ImmediateContext;
        ctx.CopyResource(_cpuStagingNv12, nv12Texture);

        int w = (int)desc.Width;
        int h = (int)desc.Height;
        int nv12Size = w * h * 3 / 2;
        var memBuf = MediaFactory.MFCreateMemoryBuffer(nv12Size);

        var mapped = ctx.Map(_cpuStagingNv12, 0, MapMode.Read);
        try
        {
            memBuf.Lock(out IntPtr dstPtr, out _, out _);
            try
            {
                unsafe
                {
                    byte* src = (byte*)mapped.DataPointer;
                    byte* dst = (byte*)dstPtr;
                    uint pitch = mapped.RowPitch;

                    for (int row = 0; row < h; row++)
                    {
                        Buffer.MemoryCopy(src + row * pitch, dst + row * w, w, w);
                    }

                    byte* srcUv = src + h * pitch;
                    byte* dstUv = dst + w * h;
                    for (int row = 0; row < h / 2; row++)
                    {
                        Buffer.MemoryCopy(srcUv + row * pitch, dstUv + row * w, w, w);
                    }
                }
            }
            finally
            {
                memBuf.Unlock();
            }
            memBuf.CurrentLength = nv12Size;
        }
        finally
        {
            ctx.Unmap(_cpuStagingNv12, 0);
        }

        return memBuf;
    }

    private void ConfigureCodecApi(IMFTransform mft, int bitrateKbps)
    {
        try
        {
            int hr = Marshal.QueryInterface(mft.NativePointer, CodecApiGuids.ICodecApiIid, out IntPtr codecPtr);
            if (hr == 0 && codecPtr != IntPtr.Zero)
            {
                _codecApi = new CodecApiInteropAccessor(codecPtr);
                bool lowLatOk = _codecApi.TrySetBool(CodecApiGuids.AVLowLatencyMode, true);
                if (!lowLatOk)
                    lowLatOk = _codecApi.TrySetUInt32(CodecApiGuids.AVLowLatencyMode, 1);

                bool rcOk = _codecApi.TrySetUInt32(CodecApiGuids.AVEncCommonRateControlMode, CodecApiGuids.RateControlLowDelayVbr);
                if (!rcOk)
                    _codecApi.TrySetUInt32(CodecApiGuids.AVEncCommonRateControlMode, 0); // CBR fallback for SW MFT

                _codecApi.TrySetUInt32(CodecApiGuids.AVEncCommonMeanBitRate, (uint)(bitrateKbps * 1000));
                _codecApi.TrySetUInt32(CodecApiGuids.AVEncCommonMaxBitRate, (uint)(bitrateKbps * 1300));
                _codecApi.TrySetUInt32(CodecApiGuids.AVEncMPVDefaultBPictureCount, 0);
                _codecApi.TrySetBool(CodecApiGuids.AVEncH264CABACEnable, false);

                DiagnosticsLogger.Debug(DiagnosticsCategory.Encoder, $"CodecAPI configured on '{EncoderName}': LowLatency={lowLatOk}");
            }
        }
        catch (Exception ex)
        {
            DiagnosticsLogger.Debug(DiagnosticsCategory.Encoder, $"Optional CodecAPI config skipped on '{EncoderName}': {ex.Message}");
        }
    }

    private static bool ContainsKeyNal(ReadOnlySpan<byte> annexB, VideoCodecKind codec)
    {
        for (int i = 0; i < annexB.Length - 4; i++)
        {
            int startLen = 0;
            if (annexB[i] == 0 && annexB[i + 1] == 0 && annexB[i + 2] == 1)
                startLen = 3;
            else if (i + 4 < annexB.Length && annexB[i] == 0 && annexB[i + 1] == 0 && annexB[i + 2] == 0 && annexB[i + 3] == 1)
                startLen = 4;

            if (startLen == 0) continue;

            byte nalHdr = annexB[i + startLen];
            if (codec == VideoCodecKind.H264)
            {
                int nalType = nalHdr & 0x1F;
                if (nalType is 5 or 7) return true;
            }
            else
            {
                int nalType = (nalHdr >> 1) & 0x3F;
                if (nalType is 19 or 20 or 32) return true;
            }

            i += startLen;
        }
        return false;
    }

    private static ulong PackUInt32Pair(uint high, uint low) => ((ulong)high << 32) | low;

    private void TearDownTransform()
    {
        _codecApi?.Dispose();
        _codecApi = null;
        _eventGenerator?.Dispose();
        _eventGenerator = null;
        _transform?.Dispose();
        _transform = null;
        _dxgiDeviceManager?.Dispose();
        _dxgiDeviceManager = null;
    }

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        lock (_gate)
        {
            _cpuStagingNv12?.Dispose();
            _cpuStagingNv12 = null;
            TearDownTransform();
        }
    }

    private sealed class CodecApiInteropAccessor : IDisposable
    {
        private IntPtr _rawPtr;
        private readonly CodecApiGuids.ICodecAPI _api;

        public CodecApiInteropAccessor(IntPtr rawPtr)
        {
            _rawPtr = rawPtr;
            _api = (CodecApiGuids.ICodecAPI)Marshal.GetObjectForIUnknown(rawPtr);
        }

        public bool TrySetUInt32(Guid key, uint val)
        {
            var v = CodecApiGuids.PropVariant.FromUInt32(val);
            return _api.SetValue(key, v) >= 0;
        }

        public bool TrySetBool(Guid key, bool val)
        {
            var v = CodecApiGuids.PropVariant.FromBool(val);
            return _api.SetValue(key, v) >= 0;
        }

        public void Dispose()
        {
            if (_rawPtr != IntPtr.Zero)
            {
                Marshal.Release(_rawPtr);
                _rawPtr = IntPtr.Zero;
            }
        }
    }
}
