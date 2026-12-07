using AnyRemote.Core.Diagnostics;
using Vortice.Direct3D;
using Vortice.Direct3D11;
using Vortice.DXGI;
using Windows.Graphics.Capture;
using Windows.Graphics.DirectX;
using Windows.Graphics.DirectX.Direct3D11;

namespace AnyRemote.Capture;

public sealed record CapturedFrameEventArgs(
    ID3D11Texture2D BgraTexture,
    int Width,
    int Height,
    long TimestampTicks);

/// <summary>
/// Captures a Windows monitor via Windows.Graphics.Capture (WGC) directly into GPU ID3D11Texture2D frames.
/// </summary>
public sealed class WgcScreenCapturer : IScreenCapturer
{
    public ID3D11Device D3D11Device { get; }
    public string BackendName => "Windows.Graphics.Capture";

    public static bool IsAvailable()
    {
        try
        {
            return GraphicsCaptureSession.IsSupported();
        }
        catch (Exception ex)
        {
            DiagnosticsLogger.Warning(DiagnosticsCategory.Capture, $"WGC capability probe failed: {ex.Message}");
            return false;
        }
    }

    private readonly IDirect3DDevice _winRtDevice;
    private readonly GraphicsCaptureItem _captureItem;
    private Direct3D11CaptureFramePool? _framePool;
    private GraphicsCaptureSession? _session;
    private int _currentWidth;
    private int _currentHeight;
    private long _minFrameIntervalTicks;
    private long _lastEmittedTicks;
    private bool _disposed;

    public event Action<CapturedFrameEventArgs>? FrameCaptured;

    public int NativeWidth => _currentWidth;
    public int NativeHeight => _currentHeight;

    public WgcScreenCapturer(MonitorDescriptor monitor, int targetFps = 60)
    {
        if (!GraphicsCaptureSession.IsSupported())
            throw new PlatformNotSupportedException("Windows Graphics Capture is not supported on this OS/GPU.");

        FeatureLevel[] levels = [FeatureLevel.Level_11_1, FeatureLevel.Level_11_0];
        D3D11.D3D11CreateDevice(
            null,
            DriverType.Hardware,
            DeviceCreationFlags.BgraSupport | DeviceCreationFlags.VideoSupport,
            levels,
            out ID3D11Device? device,
            out FeatureLevel _).CheckError();

        D3D11Device = device!;
        using (var mt = D3D11Device.QueryInterface<ID3D11Multithread>())
        {
            mt.SetMultithreadProtected(true);
        }

        _winRtDevice = WinRtInterop.CreateWinRtD3D11Device(D3D11Device);
        _captureItem = WinRtInterop.CreateCaptureItemForMonitor(monitor.HMonitor);
        _currentWidth = Math.Max(1, _captureItem.Size.Width);
        _currentHeight = Math.Max(1, _captureItem.Size.Height);
        SetTargetFps(targetFps);
    }

    public void SetTargetFps(int fps)
    {
        int clamped = Math.Clamp(fps, 10, 120);
        // Allow 15% VSync arrival jitter so 60Hz frames arriving slightly early aren't dropped to 30fps
        _minFrameIntervalTicks = (long)(TimeSpan.FromSeconds(1.0 / clamped).Ticks * 0.85);
    }

    public void Start(bool captureCursor = true)
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        if (_session is not null) return;

        _framePool = Direct3D11CaptureFramePool.CreateFreeThreaded(
            _winRtDevice,
            DirectXPixelFormat.B8G8R8A8UIntNormalized,
            2,
            _captureItem.Size);

        _framePool.FrameArrived += OnFrameArrived;

        _session = _framePool.CreateCaptureSession(_captureItem);
        _session.IsCursorCaptureEnabled = captureCursor;
        try
        {
            // Available on Windows 11 22000+ to suppress yellow capture border
            _session.IsBorderRequired = false;
        }
        catch
        {
            // Ignore on Windows 10 or systems lacking borderless capture entitlement
        }

        _session.StartCapture();
    }

    private void OnFrameArrived(Direct3D11CaptureFramePool sender, object args)
    {
        if (_disposed) return;

        using var frame = sender.TryGetNextFrame();
        if (frame is null) return;

        if (frame.ContentSize.Width != _currentWidth || frame.ContentSize.Height != _currentHeight)
        {
            _currentWidth = Math.Max(1, frame.ContentSize.Width);
            _currentHeight = Math.Max(1, frame.ContentSize.Height);
            sender.Recreate(
                _winRtDevice,
                DirectXPixelFormat.B8G8R8A8UIntNormalized,
                2,
                frame.ContentSize);
        }

        long nowTicks = frame.SystemRelativeTime.Ticks;
        if (nowTicks - _lastEmittedTicks < _minFrameIntervalTicks)
            return;
        _lastEmittedTicks = nowTicks;

        using var texture = WinRtInterop.GetD3D11TextureFromSurface(frame.Surface);
        FrameCaptured?.Invoke(new CapturedFrameEventArgs(texture, _currentWidth, _currentHeight, nowTicks));
    }

    public void Stop()
    {
        if (_framePool is not null)
            _framePool.FrameArrived -= OnFrameArrived;

        _session?.Dispose();
        _session = null;
        _framePool?.Dispose();
        _framePool = null;
    }

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        Stop();
        _winRtDevice.Dispose();
        D3D11Device.Dispose();
    }
}
