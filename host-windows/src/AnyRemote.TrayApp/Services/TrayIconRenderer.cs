using System.Collections.Concurrent;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Windows;

namespace AnyRemote.TrayApp.Services;

public enum TrayVisualState
{
    Ready,
    ActiveSession,
    Disabled
}

public static class TrayIconRenderer
{
    private static readonly ConcurrentDictionary<TrayVisualState, Icon> IconCache = new();

    [DllImport("user32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool DestroyIcon(IntPtr hIcon);

    public static Icon CreateIcon(TrayVisualState state)
    {
        return IconCache.GetOrAdd(state, BuildNativeIcon);
    }

    private static Icon BuildNativeIcon(TrayVisualState state)
    {
        try
        {
            var logoRes = Application.GetResourceStream(new Uri("pack://application:,,,/Assets/sara-logo.png"));
            if (logoRes is not null)
            {
                using var stream = logoRes.Stream;
                using var logoImg = Image.FromStream(stream);
                using var trayBmp = new Bitmap(32, 32, System.Drawing.Imaging.PixelFormat.Format32bppArgb);
                using var logoGraphics = Graphics.FromImage(trayBmp);
                logoGraphics.SmoothingMode = SmoothingMode.AntiAlias;
                logoGraphics.InterpolationMode = InterpolationMode.HighQualityBicubic;
                logoGraphics.Clear(Color.Transparent);
                logoGraphics.DrawImage(logoImg, 0, 0, 32, 32);

                if (state == TrayVisualState.Disabled)
                {
                    using var dimPath = CreateRoundedRect(new RectangleF(0f, 0f, 32f, 32f), 7f);
                    using var dimBrush = new SolidBrush(Color.FromArgb(120, 15, 23, 42));
                    logoGraphics.FillPath(dimBrush, dimPath);
                }

                if (state == TrayVisualState.ActiveSession || state == TrayVisualState.Disabled)
                {
                    Color dotColor = state == TrayVisualState.ActiveSession
                        ? Color.FromArgb(255, 34, 197, 94)
                        : Color.FromArgb(255, 148, 163, 184);
                    using var dotBrush = new SolidBrush(dotColor);
                    using var dotPen = new Pen(Color.White, 1.5f);
                    logoGraphics.FillEllipse(dotBrush, 20f, 20f, 10f, 10f);
                    logoGraphics.DrawEllipse(dotPen, 20f, 20f, 10f, 10f);
                }

                IntPtr logoHicon = trayBmp.GetHicon();
                try
                {
                    using var transient = Icon.FromHandle(logoHicon);
                    return (Icon)transient.Clone();
                }
                finally
                {
                    DestroyIcon(logoHicon);
                }
            }
        }
        catch
        {
            // Fall back to icon resource or GDI+ vector badge below
        }

        if (state == TrayVisualState.Ready)
        {
            try
            {
                var resource = Application.GetResourceStream(new Uri("pack://application:,,,/Assets/anyremote.ico"));
                if (resource is not null)
                {
                    using var stream = resource.Stream;
                    return new Icon(stream, 32, 32);
                }
            }
            catch
            {
                // Fall back to GDI+ vector badge below
            }
        }

        using var bmp = new Bitmap(32, 32, System.Drawing.Imaging.PixelFormat.Format32bppArgb);
        using var g = Graphics.FromImage(bmp);
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.Clear(Color.Transparent);

        Color bgStart = state switch
        {
            TrayVisualState.ActiveSession => Color.FromArgb(255, 16, 85, 58),
            TrayVisualState.Disabled => Color.FromArgb(255, 51, 65, 85),
            _ => Color.FromArgb(255, 23, 37, 84)
        };
        Color bgEnd = state switch
        {
            TrayVisualState.ActiveSession => Color.FromArgb(255, 15, 23, 42),
            TrayVisualState.Disabled => Color.FromArgb(255, 30, 41, 59),
            _ => Color.FromArgb(255, 9, 13, 22)
        };
        Color border = state switch
        {
            TrayVisualState.ActiveSession => Color.FromArgb(255, 34, 197, 94),
            TrayVisualState.Disabled => Color.FromArgb(255, 148, 163, 184),
            _ => Color.FromArgb(255, 56, 189, 248)
        };

        using (var path = CreateRoundedRect(new RectangleF(1.5f, 1.5f, 29f, 29f), 7f))
        using (var fill = new LinearGradientBrush(new PointF(0, 0), new PointF(32, 32), bgStart, bgEnd))
        using (var pen = new Pen(border, 1.6f))
        {
            g.FillPath(fill, path);
            g.DrawPath(pen, path);
        }

        using (var monitorPath = CreateRoundedRect(new RectangleF(6.5f, 7.5f, 17f, 11.5f), 2f))
        using (var whitePen = new Pen(Color.White, 2.0f) { StartCap = LineCap.Round, EndCap = LineCap.Round })
        {
            g.DrawPath(whitePen, monitorPath);
            g.DrawLine(whitePen, 11.5f, 22.5f, 18.5f, 22.5f);
        }

        if (state == TrayVisualState.ActiveSession)
        {
            using var dotBrush = new SolidBrush(Color.FromArgb(255, 74, 222, 128));
            using var dotPen = new Pen(Color.White, 1.3f);
            g.FillEllipse(dotBrush, 21f, 2f, 9f, 9f);
            g.DrawEllipse(dotPen, 21f, 2f, 9f, 9f);
        }

        IntPtr rawHicon = bmp.GetHicon();
        try
        {
            using var transient = Icon.FromHandle(rawHicon);
            return (Icon)transient.Clone();
        }
        finally
        {
            DestroyIcon(rawHicon);
        }
    }

    private static GraphicsPath CreateRoundedRect(RectangleF bounds, float radius)
    {
        float d = radius * 2f;
        var path = new GraphicsPath();
        path.AddArc(bounds.X, bounds.Y, d, d, 180, 90);
        path.AddArc(bounds.Right - d, bounds.Y, d, d, 270, 90);
        path.AddArc(bounds.Right - d, bounds.Bottom - d, d, d, 0, 90);
        path.AddArc(bounds.X, bounds.Bottom - d, d, d, 90, 90);
        path.CloseFigure();
        return path;
    }
}
