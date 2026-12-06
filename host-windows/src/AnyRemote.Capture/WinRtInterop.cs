using System.Runtime.InteropServices;
using Vortice.Direct3D;
using Vortice.Direct3D11;
using Vortice.DXGI;
using Windows.Graphics.Capture;
using Windows.Graphics.DirectX.Direct3D11;

namespace AnyRemote.Capture;

internal static class WinRtInterop
{
    [DllImport("d3d11.dll", EntryPoint = "CreateDirect3D11DeviceFromDXGIDevice", SetLastError = false)]
    private static extern int CreateDirect3D11DeviceFromDXGIDevice(IntPtr dxgiDevice, out IntPtr graphicsDevice);

    [ComImport]
    [Guid("3628E81B-3CAC-4C60-B7F4-23CE0E0C3356")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IGraphicsCaptureItemInterop
    {
        [PreserveSig]
        int CreateForWindow(IntPtr window, in Guid iid, out IntPtr result);

        [PreserveSig]
        int CreateForMonitor(IntPtr monitor, in Guid iid, out IntPtr result);
    }

    [ComImport]
    [Guid("A9B3D012-3DF2-4EE3-B8D1-8695F457D3C1")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IDirect3DDxgiInterfaceAccess
    {
        [PreserveSig]
        int GetInterface(in Guid iid, out IntPtr p);
    }

    private static readonly Guid GraphicsCaptureItemIid = new("79C3F95B-31F7-4EC2-A464-632EF5D30760");
    private static readonly Guid D3D11Texture2DIid = new("6F15AAF2-D208-4E89-9AB4-489535D34F9C");

    public static IDirect3DDevice CreateWinRtD3D11Device(ID3D11Device d3dDevice)
    {
        using var dxgiDevice = d3dDevice.QueryInterface<IDXGIDevice>();
        int hr = CreateDirect3D11DeviceFromDXGIDevice(dxgiDevice.NativePointer, out IntPtr raw);
        Marshal.ThrowExceptionForHR(hr);
        try
        {
            return WinRT.MarshalInspectable<IDirect3DDevice>.FromAbi(raw);
        }
        finally
        {
            if (raw != IntPtr.Zero)
                Marshal.Release(raw);
        }
    }

    public static GraphicsCaptureItem CreateCaptureItemForMonitor(IntPtr hMonitor)
    {
        var interop = GraphicsCaptureItem.As<IGraphicsCaptureItemInterop>();
        int hr = interop.CreateForMonitor(hMonitor, GraphicsCaptureItemIid, out IntPtr raw);
        Marshal.ThrowExceptionForHR(hr);
        try
        {
            return GraphicsCaptureItem.FromAbi(raw);
        }
        finally
        {
            if (raw != IntPtr.Zero)
                Marshal.Release(raw);
        }
    }

    public static ID3D11Texture2D GetD3D11TextureFromSurface(IDirect3DSurface surface)
    {
        var access = WinRT.CastExtensions.As<IDirect3DDxgiInterfaceAccess>(surface);
        int hr = access.GetInterface(D3D11Texture2DIid, out IntPtr texPtr);
        Marshal.ThrowExceptionForHR(hr);
        return new ID3D11Texture2D(texPtr);
    }
}
