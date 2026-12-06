using System.Windows;

namespace AnyRemote.TrayApp.Views;

public partial class ApprovalDialog : Window
{
    public ApprovalDialog(string title, string body, string sasOrDeviceId)
    {
        InitializeComponent();
        TitleLabel.Text = title;
        BodyLabel.Text = body;
        SasLabel.Text = sasOrDeviceId;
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
