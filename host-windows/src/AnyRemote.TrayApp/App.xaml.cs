using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media.Animation;
using AnyRemote.Core.Config;
using AnyRemote.Core.Diagnostics;
using AnyRemote.Core.Security;
using AnyRemote.Network.Session;
using AnyRemote.TrayApp.Services;
using AnyRemote.TrayApp.Themes;
using AnyRemote.TrayApp.ViewModels;
using AnyRemote.TrayApp.Views;
using H.NotifyIcon;

namespace AnyRemote.TrayApp;

public partial class App : Application
{
    private const string ShowWindowEventName = @"Local\AnyRemoteHostShowWindow";
    private Mutex? _singleInstanceMutex;
    private EventWaitHandle? _showWindowEvent;
    private CancellationTokenSource? _activationCts;
    private TaskbarIcon? _trayIcon;
    private HostSessionCoordinator? _coordinator;
    private MainViewModel? _mainViewModel;
    private MainWindow? _mainWindow;
    private PrivacyBannerWindow? _privacyBanner;

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);

        Timeline.DesiredFrameRateProperty.OverrideMetadata(
            typeof(Timeline),
            new FrameworkPropertyMetadata { DefaultValue = 60 });

        _singleInstanceMutex = new Mutex(true, @"Local\AnyRemoteHostSingleInstance", out bool createdNew);
        if (!createdNew)
        {
            try
            {
                if (EventWaitHandle.TryOpenExisting(ShowWindowEventName, out var showEvt))
                {
                    using (showEvt) { showEvt.Set(); }
                    Shutdown();
                    return;
                }
            }
            catch { }

            MessageBox.Show("AnyRemote Host is already running in the system tray.", "AnyRemote", MessageBoxButton.OK, MessageBoxImage.Information);
            Shutdown();
            return;
        }

        _showWindowEvent = new EventWaitHandle(false, EventResetMode.AutoReset, ShowWindowEventName);
        _activationCts = new CancellationTokenSource();
        StartActivationListener(_activationCts.Token);

        DiagnosticsLogger.EnableDefaultFileSink();
        DiagnosticsLogger.Info(DiagnosticsCategory.General, "AnyRemote Windows Host starting up.");

        var settings = HostSettings.Load();
        var trustStore = new DpapiTrustStore();
        ThemeManager.ApplyTheme(Resources, ThemeManager.ResolveIsDark(settings.Theme));

        _coordinator = new HostSessionCoordinator(trustStore, settings);
        _coordinator.PairingApprovalRequested += OnPairingApprovalRequested;
        _coordinator.SessionApprovalRequested += OnSessionApprovalRequested;
        _coordinator.ClipboardReceived += OnClipboardReceived;

        _mainViewModel = new MainViewModel(_coordinator, Dispatcher);
        _mainViewModel.ThemeApplied += isDark => ThemeManager.ApplyTheme(Resources, isDark);
        _mainViewModel.ActiveSessionBannerChanged += UpdatePrivacyBanner;
        _mainViewModel.TrayVisualUpdateRequested += UpdateTrayIconVisual;

        _mainWindow = new MainWindow(_mainViewModel);

        bool startMinimized = e.Args.Contains("--minimized", StringComparer.OrdinalIgnoreCase);
        if (!startMinimized)
        {
            ShowMainWindow();
        }

        InitializeTrayIcon();
        var coordinator = _coordinator;
        _ = Task.Run(() =>
        {
            try
            {
                coordinator.Start();
            }
            catch (Exception ex)
            {
                DiagnosticsLogger.Error(DiagnosticsCategory.Connection, "Failed to start host session coordinator.", ex);
            }
        });
    }

    private void StartActivationListener(CancellationToken ct)
    {
        var evt = _showWindowEvent;
        if (evt is null) return;
        _ = Task.Run(() =>
        {
            var handles = new WaitHandle[] { evt, ct.WaitHandle };
            while (!ct.IsCancellationRequested)
            {
                int idx = WaitHandle.WaitAny(handles);
                if (idx == 0)
                {
                    Dispatcher.InvokeAsync(ShowMainWindow);
                }
                else
                {
                    break;
                }
            }
        }, ct);
    }

    private void InitializeTrayIcon()
    {
        try
        {
            _trayIcon = new TaskbarIcon
            {
                ToolTipText = $"AnyRemote ({_coordinator!.HostDeviceId})",
                Icon = TrayIconRenderer.CreateIcon(TrayVisualState.Ready)
            };

            _trayIcon.TrayMouseDoubleClick += (_, _) => ShowMainWindow();

            var menu = new ContextMenu();

            var openItem = new MenuItem { Header = "Open AnyRemote Dashboard" };
            openItem.Click += (_, _) => ShowMainWindow();

            var pairItem = new MenuItem { Header = "Pair New Mobile Device..." };
            pairItem.Click += (_, _) =>
            {
                ShowMainWindow();
                _mainViewModel?.GeneratePairingQrCommand.Execute(null);
            };

            var toggleItem = new MenuItem { Header = "Toggle Remote Access" };
            toggleItem.Click += (_, _) => _mainViewModel?.ToggleRemoteAccessCommand.Execute(null);

            var killItem = new MenuItem { Header = "Emergency Disconnect All" };
            killItem.Click += async (_, _) =>
            {
                if (_mainViewModel is not null)
                    await _mainViewModel.EmergencyDisconnectCommand.ExecuteAsync(null);
            };

            var exitItem = new MenuItem { Header = "Exit AnyRemote" };
            exitItem.Click += async (_, _) => await ExitApplicationAsync();

            menu.Items.Add(openItem);
            menu.Items.Add(pairItem);
            menu.Items.Add(new Separator());
            menu.Items.Add(toggleItem);
            menu.Items.Add(killItem);
            menu.Items.Add(new Separator());
            menu.Items.Add(exitItem);

            _trayIcon.ContextMenu = menu;
            _trayIcon.ForceCreate(enablesEfficiencyMode: false);
        }
        catch (Exception ex)
        {
            DiagnosticsLogger.Warning(DiagnosticsCategory.General, $"Tray icon initialization skipped: {ex.Message}");
            try { _trayIcon?.Dispose(); } catch { }
            _trayIcon = null;
        }
    }

    private void UpdateTrayIconVisual(TrayVisualState state, string tooltip)
    {
        if (_trayIcon is null) return;
        try
        {
            _trayIcon.ToolTipText = tooltip;
            _trayIcon.Icon = TrayIconRenderer.CreateIcon(state);
        }
        catch (Exception ex)
        {
            DiagnosticsLogger.Warning(DiagnosticsCategory.General, $"Tray icon visual update failed: {ex.Message}");
        }
    }

    private void UpdatePrivacyBanner(ActiveSessionInfo? info)
    {
        if (info is null)
        {
            _privacyBanner?.Hide();
            return;
        }

        if (_privacyBanner is null)
        {
            _privacyBanner = new PrivacyBannerWindow();
            _privacyBanner.DisconnectRequested += async () =>
            {
                if (_coordinator is not null)
                    await _coordinator.TerminateActiveSessionAsync();
            };
        }

        string pathStr = info.PathKind switch
        {
            SessionPathKind.LanDirect => "LAN",
            SessionPathKind.P2PDirect => "P2P",
            SessionPathKind.TurnRelay => "Relay",
            _ => "Live"
        };
        _privacyBanner.UpdateSession(info.ClientName, pathStr);
        if (!_privacyBanner.IsVisible)
            _privacyBanner.Show();
    }

    private Task<bool> OnPairingApprovalRequested(PendingPairingApproval pending)
    {
        return Dispatcher.InvokeAsync(() =>
        {
            string formattedSas = $"{pending.ShortAuthString[..3]} {pending.ShortAuthString[3..]}";
            var dlg = new ApprovalDialog(
                "Pair New Mobile Device?",
                $"Allow '{pending.Request.ClientName}' ({pending.Request.Platform}, {pending.Request.ClientId}) to pair with this Windows PC?",
                formattedSas,
                defaultTrustAlways: true);

            bool approved = dlg.ShowDialog() == true;
            if (approved)
            {
                pending.AlwaysTrustApproved = dlg.AlwaysTrust;
                _mainViewModel?.ClosePairingCommand.Execute(null);
                _mainViewModel?.RefreshPairedDevices();
            }
            return approved;
        }).Task;
    }

    private Task<bool> OnSessionApprovalRequested(TrustedDevice device)
    {
        return Dispatcher.InvokeAsync(() =>
        {
            var dlg = new ApprovalDialog(
                "Incoming Remote Session",
                $"'{device.DeviceName}' ({device.DeviceId}) wants to view and control your desktop.",
                device.DeviceId,
                defaultTrustAlways: device.AlwaysTrust);
            bool approved = dlg.ShowDialog() == true;
            if (approved && dlg.AlwaysTrust && (!device.AlwaysTrust || device.RequireApprovalPerSession))
            {
                device.AlwaysTrust = true;
                device.RequireApprovalPerSession = false;
                _coordinator?.TrustStore.AddOrUpdateTrustedDevice(device);
                _mainViewModel?.RefreshPairedDevices();
            }
            return approved;
        }).Task;
    }

    private void OnClipboardReceived(string deviceId, string text)
    {
        Dispatcher.InvokeAsync(() =>
        {
            try { Clipboard.SetText(text); } catch { }
        });
    }

    private void ShowMainWindow()
    {
        if (_mainWindow is null) return;
        _mainWindow.Show();
        if (_mainWindow.WindowState == WindowState.Minimized)
            _mainWindow.WindowState = WindowState.Normal;
        _mainWindow.Activate();
    }

    private async Task ExitApplicationAsync()
    {
        _privacyBanner?.Close();
        if (_mainWindow is not null)
        {
            _mainWindow.AllowRealClose = true;
            _mainWindow.Close();
        }
        _mainViewModel?.Dispose();
        if (_coordinator is not null)
            await _coordinator.DisposeAsync();
        _trayIcon?.Dispose();
        _activationCts?.Cancel();
        _activationCts?.Dispose();
        _showWindowEvent?.Dispose();
        _singleInstanceMutex?.Dispose();
        Shutdown();
    }
}
