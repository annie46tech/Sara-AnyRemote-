using System.Windows;
using System.Windows.Media;

namespace AnyRemote.TrayApp.Services;

public enum TrayVisualState
{
    Ready,
    ActiveSession,
    Disabled
}

public static class TrayIconRenderer
{
    public static DrawingImage CreateIcon(TrayVisualState state)
    {
        var group = new DrawingGroup();

        // Background rounded badge
        Color bgColor = state switch
        {
            TrayVisualState.ActiveSession => Color.FromRgb(22, 163, 74),
            TrayVisualState.Disabled => Color.FromRgb(100, 116, 139),
            _ => Color.FromRgb(37, 99, 235)
        };

        var bgRect = new RectangleGeometry(new Rect(2, 2, 28, 28), 7, 7);
        group.Children.Add(new GeometryDrawing(new SolidColorBrush(bgColor), null, bgRect));

        // Stylized monitor outline
        var screenRect = new RectangleGeometry(new Rect(7, 8, 18, 12), 2, 2);
        group.Children.Add(new GeometryDrawing(null, new Pen(Brushes.White, 2.2), screenRect));

        var standLine = new LineGeometry(new Point(12, 23.5), new Point(20, 23.5));
        group.Children.Add(new GeometryDrawing(null, new Pen(Brushes.White, 2.2) { StartLineCap = PenLineCap.Round, EndLineCap = PenLineCap.Round }, standLine));

        // Live emerald indicator dot when streaming
        if (state == TrayVisualState.ActiveSession)
        {
            var dot = new EllipseGeometry(new Point(25, 7), 4.5, 4.5);
            group.Children.Add(new GeometryDrawing(new SolidColorBrush(Color.FromRgb(74, 222, 128)), new Pen(Brushes.White, 1.3), dot));
        }

        var img = new DrawingImage(group);
        img.Freeze();
        return img;
    }
}
