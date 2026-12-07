using System.ComponentModel;
using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using AnyRemote.TrayApp.ViewModels;

namespace AnyRemote.TrayApp.Views;

public partial class MainWindow : Window
{
    private double _targetScrollOffset;
    private bool _isSmoothScrolling;
    private long _lastScrollTick;

    public bool AllowRealClose { get; set; }

    public MainWindow(MainViewModel viewModel)
    {
        InitializeComponent();
        DataContext = viewModel;
    }

    protected override void OnClosing(CancelEventArgs e)
    {
        if (!AllowRealClose)
        {
            StopSmoothScroll();
            e.Cancel = true;
            Hide();
            return;
        }
        StopSmoothScroll();
        base.OnClosing(e);
    }

    private void MainScrollViewer_PreviewMouseWheel(object sender, MouseWheelEventArgs e)
    {
        if (MainScrollViewer is null || MainScrollViewer.ScrollableHeight <= 0)
            return;

        if (!_isSmoothScrolling)
        {
            _targetScrollOffset = MainScrollViewer.VerticalOffset;
            _lastScrollTick = Stopwatch.GetTimestamp();
            _isSmoothScrolling = true;
            CompositionTarget.Rendering += OnSmoothScrollFrame;
        }

        _targetScrollOffset = Math.Clamp(
            _targetScrollOffset - (e.Delta * 0.72),
            0,
            MainScrollViewer.ScrollableHeight);
        e.Handled = true;
    }

    private void OnSmoothScrollFrame(object? sender, EventArgs e)
    {
        if (MainScrollViewer is null)
        {
            StopSmoothScroll();
            return;
        }

        long now = Stopwatch.GetTimestamp();
        double dt = Math.Clamp((double)(now - _lastScrollTick) / Stopwatch.Frequency, 0.001, 0.05);
        _lastScrollTick = now;

        double current = MainScrollViewer.VerticalOffset;
        double delta = _targetScrollOffset - current;
        if (Math.Abs(delta) < 0.4)
        {
            MainScrollViewer.ScrollToVerticalOffset(_targetScrollOffset);
            StopSmoothScroll();
            return;
        }

        double alpha = 1.0 - Math.Exp(-16.0 * dt);
        MainScrollViewer.ScrollToVerticalOffset(current + (delta * alpha));
    }

    private void StopSmoothScroll()
    {
        if (!_isSmoothScrolling) return;
        _isSmoothScrolling = false;
        CompositionTarget.Rendering -= OnSmoothScrollFrame;
    }

    private void ClipboardCheckChanged(object sender, RoutedEventArgs e)
    {
        if (sender is CheckBox { DataContext: TrustedDeviceItem item } &&
            DataContext is MainViewModel vm)
        {
            vm.UpdateDeviceClipboardPermission(item);
        }
    }

    private void TrustCheckChanged(object sender, RoutedEventArgs e)
    {
        if (sender is CheckBox { DataContext: TrustedDeviceItem item } &&
            DataContext is MainViewModel vm)
        {
            vm.UpdateDeviceTrust(item);
        }
    }
}
