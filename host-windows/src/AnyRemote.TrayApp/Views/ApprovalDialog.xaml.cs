using System.Windows;

namespace AnyRemote.TrayApp.Views;

public partial class ApprovalDialog : Window
{
    public bool AlwaysTrust => TrustAlwaysCheckBox.IsChecked == true;

    public ApprovalDialog(string title, string body, string sasOrDeviceId, bool defaultTrustAlways = true)
    {
        InitializeComponent();
        TitleLabel.Text = title;
        BodyLabel.Text = body;
        SasLabel.Text = sasOrDeviceId;
        TrustAlwaysCheckBox.IsChecked = defaultTrustAlways;
    }

    private void ApproveClicked(object sender, RoutedEventArgs e)
    {
        DialogResult = true;
        Close();
    }

    private void DenyClicked(object sender, RoutedEventArgs e)
    {
        DialogResult = false;
        Close();
    }
}
