using System.Runtime.InteropServices;
using Vortice.DXGI;

namespace AnyRemote.Capture;

public sealed record MonitorDescriptor(
    int Index,
    string DeviceName,
    IntPtr HMonitor,
    int Left,
    int Top,
    int Width,
    int Height,
    bool IsPrimary);

public static class MonitorEnumerator
{
    [DllImport("user32.dll")]
    private static extern IntPtr MonitorFromPoint(POINT pt, uint dwFlags);

    [DllImport("user32.dll")]
    private static extern IntPtr SetThreadDpiAwarenessContext(IntPtr dpiContext);

    private static readonly IntPtr DpiAwarenessContextPerMonitorAwareV2 = new(-4);

    [StructLayout(LayoutKind.Sequential)]
    private struct POINT
    {
        public int X;
        public int Y;
    }

    private const uint MonitorDefaultToPrimary = 1;

    public static IReadOnlyList<MonitorDescriptor> GetMonitors()
    {
        IntPtr previousDpiContext = SetThreadDpiAwarenessContext(DpiAwarenessContextPerMonitorAwareV2);
        try
        {
            var list = new List<MonitorDescriptor>();
            IntPtr primaryHMon = MonitorFromPoint(new POINT { X = 0, Y = 0 }, MonitorDefaultToPrimary);

            using var factory = DXGI.CreateDXGIFactory1<IDXGIFactory1>();
            int idx = 0;
            for (uint a = 0; factory.EnumAdapters1(a, out var adapter).Success; a++)
            {
                using (adapter)
                {
                    for (uint o = 0; adapter.EnumOutputs(o, out var output).Success; o++)
                    {
                        using (output)
                        {
                            var desc = output.Description;
                            if (!desc.AttachedToDesktop)
                                continue;

                            var rect = desc.DesktopCoordinates;
                            int width = rect.Right - rect.Left;
                            int height = rect.Bottom - rect.Top;
                            list.Add(new MonitorDescriptor(
                                idx++,
                                desc.DeviceName,
                                desc.Monitor,
                                rect.Left,
                                rect.Top,
                                width,
                                height,
                                desc.Monitor == primaryHMon));
                        }
                    }
                }
            }

            return list;
        }
        finally
        {
            if (previousDpiContext != IntPtr.Zero)
            {
                SetThreadDpiAwarenessContext(previousDpiContext);
            }
        }
    }

    public static MonitorDescriptor GetPrimaryMonitor()
    {
        var monitors = GetMonitors();
        return monitors.FirstOrDefault(m => m.IsPrimary)
            ?? monitors.FirstOrDefault()
            ?? throw new InvalidOperationException("No active display monitor found.");
    }
}
