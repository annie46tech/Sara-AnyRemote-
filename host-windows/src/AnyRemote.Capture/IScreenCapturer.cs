using AnyRemote.Core.Diagnostics;
using Vortice.Direct3D11;

namespace AnyRemote.Capture;

public interface IScreenCapturer : IDisposable
{
    ID3D11Device D3D11Device { get; }
    int NativeWidth { get; }
    int NativeHeight { get; }
    string BackendName { get; }

    event Action<CapturedFrameEventArgs>? FrameCaptured;

    void SetTargetFps(int fps);
    void Start(bool captureCursor = true);
    void Stop();
}

public static class ScreenCapturerFactory
{
    public static IScreenCapturer CreateBest(MonitorDescriptor monitor, int targetFps = 60)
    {
        if (WgcScreenCapturer.IsAvailable())
        {
            try
            {
                var wgc = new WgcScreenCapturer(monitor, targetFps);
                DiagnosticsLogger.Info(DiagnosticsCategory.Capture, $"Selected {wgc.BackendName} for {monitor.DeviceName} ({monitor.Width}x{monitor.Height}).");
                return wgc;
            }
            catch (Exception ex)
            {
                DiagnosticsLogger.Warning(DiagnosticsCategory.Capture, $"WGC initialization failed; falling back to DXGI Desktop Duplication: {ex.Message}");
            }
        }
        else
        {
            DiagnosticsLogger.Warning(DiagnosticsCategory.Capture, "Windows.Graphics.Capture unavailable; using DXGI Desktop Duplication fallback.");
        }

        var dxgi = new DxgiDuplicationCapturer(monitor, targetFps);
        DiagnosticsLogger.Info(DiagnosticsCategory.Capture, $"Selected {dxgi.BackendName} for {monitor.DeviceName} ({monitor.Width}x{monitor.Height}).");
        return dxgi;
    }
}
