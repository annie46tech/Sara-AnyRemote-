using System.ComponentModel;
using System.Windows;
using System.Windows.Controls;
using AnyRemote.TrayApp.ViewModels;

namespace AnyRemote.TrayApp.Views;

public partial class MainWindow : Window
{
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
            e.Cancel = true;
            Hide();
            return;
        }
        base.OnClosing(e);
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
