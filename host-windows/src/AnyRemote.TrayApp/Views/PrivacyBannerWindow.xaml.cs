using System.Windows;

namespace AnyRemote.TrayApp.Views;

public partial class PrivacyBannerWindow : Window
{
    public event Action? DisconnectRequested;

    public PrivacyBannerWindow()
    {
        InitializeComponent();
        Loaded += (_, _) => PositionTopRight();
    }

    public void UpdateSession(string clientName, string pathSummary)
    {
        StatusText.Text = $"Controlled by {clientName} ({pathSummary})";
        PositionTopRight();
    }

    private void PositionTopRight()
    {
        var work = SystemParameters.WorkArea;
        Left = work.Right - ActualWidth - 12;
        Top = work.Top + 12;
    }

    private void DisconnectClicked(object sender, RoutedEventArgs e)
    {
        DisconnectRequested?.Invoke();
    }
}
