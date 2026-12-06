using System.Diagnostics;
using AnyRemote.Core.Diagnostics;
using Vortice.Direct3D;
using Vortice.Direct3D11;
using Vortice.DXGI;

namespace AnyRemote.Capture;

/// <summary>
/// DXGI Desktop Duplication (IDXGIOutputDuplication) fallback capturer when Windows.Graphics.Capture
/// is unavailable or lacks WinRT capability. Copies frames into an owned GPU texture before ReleaseFrame().
/// </summary>
public sealed class DxgiDuplicationCapturer : IScreenCapturer
{
    private const int DxgiErrorWaitTimeout = unchecked((int)0x887A0027);
    private const int DxgiErrorAccessLost = unchecked((int)0x887A0026);

    public ID3D11Device D3D11Device { get; }
    public int NativeWidth { get; }
    public int NativeHeight { get; }
    public string BackendName => "DXGI Desktop Duplication";

    private readonly MonitorDescriptor _monitor;
    private IDXGIOutputDuplication? _duplication;
    private ID3D11Texture2D? _ownedFrameTexture;
    private CancellationTokenSource? _cts;
    private Task? _loopTask;
    private long _minIntervalTicks;
    private bool _disposed;

    public event Action<CapturedFrameEventArgs>? FrameCaptured;

    public DxgiDuplicationCapturer(MonitorDescriptor monitor, int targetFps = 60)
    {
        _monitor = monitor;
        NativeWidth = monitor.Width;
        NativeHeight = monitor.Height;
        SetTargetFps(targetFps);

        FeatureLevel[] levels = [FeatureLevel.Level_11_1, FeatureLevel.Level_11_0];
        D3D11.D3D11CreateDevice(
            null,
            DriverType.Hardware,
            DeviceCreationFlags.BgraSupport | DeviceCreationFlags.VideoSupport,
            levels,
            out ID3D11Device? dev,
            out FeatureLevel _).CheckError();

        D3D11Device = dev!;
        using var mt = D3D11Device.QueryInterface<ID3D11Multithread>();
        mt.SetMultithreadProtected(true);
    }

    public void SetTargetFps(int fps)
    {
        int clamped = Math.Clamp(fps, 10, 120);
        _minIntervalTicks = TimeSpan.FromSeconds(1.0 / clamped).Ticks;
    }

    public void Start(bool captureCursor = true)
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        if (_cts is not null) return;

        InitializeDuplication();
        _cts = new CancellationTokenSource();
        _loopTask = Task.Run(() => CaptureLoopAsync(_cts.Token));
    }

    private void InitializeDuplication()
    {
        _duplication?.Dispose();
        _duplication = null;

        using var dxgiDev = D3D11Device.QueryInterface<IDXGIDevice>();
        using var adapter = dxgiDev.GetAdapter();
        adapter.EnumOutputs((uint)_monitor.Index, out var output).CheckError();
        using (output)
        using (var output1 = output.QueryInterface<IDXGIOutput1>())
        {
            _duplication = output1.DuplicateOutput(D3D11Device);
        }
    }

    private void CaptureLoopAsync(CancellationToken ct)
    {
        long lastEmit = 0;
        while (!ct.IsCancellationRequested)
        {
            if (_duplication is null)
            {
                try
                {
                    Thread.Sleep(250);
                    InitializeDuplication();
                }
                catch (Exception ex)
                {
                    DiagnosticsLogger.Warning(DiagnosticsCategory.Capture, $"DXGI duplication re-init failed: {ex.Message}");
                    continue;
                }
            }

            var res = _duplication!.AcquireNextFrame(50, out OutduplFrameInfo frameInfo, out IDXGIResource? desktopResource);
            if (res.Code == DxgiErrorWaitTimeout)
                continue;

            if (res.Code == DxgiErrorAccessLost)
            {
                DiagnosticsLogger.Warning(DiagnosticsCategory.Capture, "DXGI duplication access lost (mode switch or UAC); reinitializing.");
                _duplication.Dispose();
                _duplication = null;
                continue;
            }

            if (res.Failure || desktopResource is null)
            {
                DiagnosticsLogger.Warning(DiagnosticsCategory.Capture, $"DXGI AcquireNextFrame failed: 0x{res.Code:X8}");
                continue;
            }

            try
            {
                if (frameInfo.LastPresentTime == 0 && frameInfo.AccumulatedFrames == 0)
                    continue;

                long now = Stopwatch.GetTimestamp();
                long elapsedTicks = (now - lastEmit) * TimeSpan.TicksPerSecond / Stopwatch.Frequency;
                if (lastEmit != 0 && elapsedTicks < _minIntervalTicks)
                    continue;
                lastEmit = now;

                using var tex = desktopResource.QueryInterface<ID3D11Texture2D>();
                var desc = tex.Description;
                if (_ownedFrameTexture is null ||
                    _ownedFrameTexture.Description.Width != desc.Width ||
                    _ownedFrameTexture.Description.Height != desc.Height)
                {
                    _ownedFrameTexture?.Dispose();
                    _ownedFrameTexture = D3D11Device.CreateTexture2D(new Texture2DDescription
                    {
                        Width = desc.Width,
                        Height = desc.Height,
                        MipLevels = 1,
                        ArraySize = 1,
                        Format = desc.Format,
                        SampleDescription = new SampleDescription(1, 0),
                        Usage = ResourceUsage.Default,
                        BindFlags = BindFlags.RenderTarget,
                        CPUAccessFlags = CpuAccessFlags.None
                    });
                }

                D3D11Device.ImmediateContext.CopyResource(_ownedFrameTexture, tex);
            }
            finally
            {
                desktopResource.Dispose();
                try { _duplication?.ReleaseFrame(); } catch { }
            }

            if (_ownedFrameTexture is not null)
            {
                FrameCaptured?.Invoke(new CapturedFrameEventArgs(
                    _ownedFrameTexture,
                    (int)_ownedFrameTexture.Description.Width,
                    (int)_ownedFrameTexture.Description.Height,
                    Stopwatch.GetTimestamp()));
            }
        }
    }

    public void Stop()
    {
        if (_cts is not null)
        {
            _cts.Cancel();
            try { _loopTask?.Wait(1000); } catch { }
            _cts.Dispose();
            _cts = null;
            _loopTask = null;
        }
        _duplication?.Dispose();
        _duplication = null;
        _ownedFrameTexture?.Dispose();
        _ownedFrameTexture = null;
    }

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        Stop();
        D3D11Device.Dispose();
    }
}
