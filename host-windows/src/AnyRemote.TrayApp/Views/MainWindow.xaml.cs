using System.ComponentModel;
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
            _isSmoothScrolling = true;
            CompositionTarget.Rendering += OnSmoothScrollFrame;
        }

        _targetScrollOffset = Math.Clamp(
            _targetScrollOffset - (e.Delta * 0.65),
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

        double current = MainScrollViewer.VerticalOffset;
        double delta = _targetScrollOffset - current;
        if (Math.Abs(delta) < 0.5)
        {
            MainScrollViewer.ScrollToVerticalOffset(_targetScrollOffset);
            StopSmoothScroll();
            return;
        }

        MainScrollViewer.ScrollToVerticalOffset(current + (delta * 0.24));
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
}
