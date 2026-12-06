using Vortice;
using Vortice.Direct3D11;
using Vortice.DXGI;
using Vortice.Mathematics;

namespace AnyRemote.Capture;

/// <summary>
/// GPU-accelerated Direct3D 11 VideoProcessor that converts captured BGRA8 textures
/// directly into scaled NV12 textures on the GPU with zero CPU memory copies.
/// </summary>
public sealed class D3D11VideoConverter : IDisposable
{
    private readonly ID3D11Device _device;
    private readonly ID3D11DeviceContext _immediateContext;
    private readonly ID3D11VideoDevice _videoDevice;
    private readonly ID3D11VideoContext _videoContext;

    private ID3D11VideoProcessorEnumerator? _enumerator;
    private ID3D11VideoProcessor? _processor;
    private ID3D11Texture2D? _bgraStagingInput;
    private ID3D11Texture2D? _nv12Output;
    private ID3D11VideoProcessorOutputView? _outputView;

    private int _srcW;
    private int _srcH;
    private int _dstW;
    private int _dstH;
    private uint _frameIndex;
    private bool _disposed;

    public D3D11VideoConverter(ID3D11Device device)
    {
        _device = device;
        _immediateContext = device.ImmediateContext;
        _videoDevice = device.QueryInterface<ID3D11VideoDevice>();
        _videoContext = _immediateContext.QueryInterface<ID3D11VideoContext>();
    }

    public ID3D11Texture2D ConvertBgraToNv12(ID3D11Texture2D bgraSource, int targetWidth, int targetHeight)
    {
        ObjectDisposedException.ThrowIf(_disposed, this);

        var srcDesc = bgraSource.Description;
        EnsurePipeline((int)srcDesc.Width, (int)srcDesc.Height, targetWidth, targetHeight);

        var inputViewDesc = new VideoProcessorInputViewDescription
        {
            FourCC = 0,
            ViewDimension = VideoProcessorInputViewDimension.Texture2D,
            Texture2D = new Texture2DVideoProcessorInputView { MipSlice = 0, ArraySlice = 0 }
        };

        ID3D11VideoProcessorInputView inputView;
        try
        {
            inputView = _videoDevice.CreateVideoProcessorInputView(bgraSource, _enumerator!, inputViewDesc);
        }
        catch
        {
            // Some capture/test textures have ShaderResource-only bind flags rejected by D3D11 VideoProcessor;
            // copy on-GPU to a BindFlags.None surface when direct view creation fails.
            _bgraStagingInput ??= _device.CreateTexture2D(new Texture2DDescription
            {
                Width = srcDesc.Width,
                Height = srcDesc.Height,
                MipLevels = 1,
                ArraySize = 1,
                Format = srcDesc.Format,
                SampleDescription = new SampleDescription(1, 0),
                Usage = ResourceUsage.Default,
                BindFlags = BindFlags.None,
                CPUAccessFlags = CpuAccessFlags.None
            });
            _immediateContext.CopyResource(_bgraStagingInput, bgraSource);
            inputView = _videoDevice.CreateVideoProcessorInputView(_bgraStagingInput, _enumerator!, inputViewDesc);
        }

        using (inputView)
        {
            var stream = new VideoProcessorStream
            {
                Enable = true,
                InputSurface = inputView
            };

            var srcRect = new RawRect(0, 0, _srcW, _srcH);
            var dstRect = new RawRect(0, 0, _dstW, _dstH);

            _videoContext.VideoProcessorSetStreamSourceRect(_processor!, 0, true, srcRect);
            _videoContext.VideoProcessorSetStreamDestRect(_processor!, 0, true, dstRect);
            _videoContext.VideoProcessorSetOutputTargetRect(_processor!, true, dstRect);

            _videoContext.VideoProcessorBlt(_processor!, _outputView!, _frameIndex++, [stream]);
            return _nv12Output!;
        }
    }

    private void EnsurePipeline(int srcW, int srcH, int dstW, int dstH)
    {
        dstW = Math.Max(64, dstW & ~1);
        dstH = Math.Max(64, dstH & ~1);

        if (_processor is not null &&
            _srcW == srcW && _srcH == srcH &&
            _dstW == dstW && _dstH == dstH)
        {
            return;
        }

        ReleasePipelineResources();

        _srcW = srcW;
        _srcH = srcH;
        _dstW = dstW;
        _dstH = dstH;

        var contentDesc = new VideoProcessorContentDescription
        {
            InputFrameFormat = VideoFrameFormat.Progressive,
            InputFrameRate = new Rational(60, 1),
            InputWidth = (uint)srcW,
            InputHeight = (uint)srcH,
            OutputFrameRate = new Rational(60, 1),
            OutputWidth = (uint)dstW,
            OutputHeight = (uint)dstH,
            Usage = VideoUsage.OptimalSpeed
        };

        _enumerator = _videoDevice.CreateVideoProcessorEnumerator(contentDesc);
        _processor = _videoDevice.CreateVideoProcessor(_enumerator, 0);

        var outTexDesc = new Texture2DDescription
        {
            Width = (uint)dstW,
            Height = (uint)dstH,
            MipLevels = 1,
            ArraySize = 1,
            Format = Format.NV12,
            SampleDescription = new SampleDescription(1, 0),
            Usage = ResourceUsage.Default,
            BindFlags = BindFlags.RenderTarget,
            CPUAccessFlags = CpuAccessFlags.None,
            MiscFlags = ResourceOptionFlags.None
        };

        _nv12Output = _device.CreateTexture2D(outTexDesc);

        var outViewDesc = new VideoProcessorOutputViewDescription
        {
            ViewDimension = VideoProcessorOutputViewDimension.Texture2D,
            Texture2D = new Texture2DVideoProcessorOutputView { MipSlice = 0 }
        };
        _outputView = _videoDevice.CreateVideoProcessorOutputView(_nv12Output, _enumerator, outViewDesc);
    }

    private void ReleasePipelineResources()
    {
        _outputView?.Dispose();
        _outputView = null;
        _nv12Output?.Dispose();
        _nv12Output = null;
        _bgraStagingInput?.Dispose();
        _bgraStagingInput = null;
        _processor?.Dispose();
        _processor = null;
        _enumerator?.Dispose();
        _enumerator = null;
    }

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        ReleasePipelineResources();
        _videoContext.Dispose();
        _videoDevice.Dispose();
        _immediateContext.Dispose();
    }
}
