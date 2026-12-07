using System.Collections.ObjectModel;
using System.Diagnostics;
using System.IO;
using System.Net.NetworkInformation;
using System.Windows;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using AnyRemote.Capture;
using AnyRemote.Core.Config;
using AnyRemote.Core.Diagnostics;
using AnyRemote.Core.Security;
using AnyRemote.Encoder;
using AnyRemote.Network.Discovery;
using AnyRemote.Network.Session;
using AnyRemote.Network.Signaling;
using AnyRemote.TrayApp.Services;
using AnyRemote.TrayApp.Themes;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using QRCoder;

namespace AnyRemote.TrayApp.ViewModels;

public sealed partial class TrustedDeviceItem : ObservableObject
{
    public string DeviceId { get; }
    public string DeviceName { get; }
    public string Platform { get; }
    public string LastSeenText { get; }

    [ObservableProperty]
    private bool _allowClipboard;

    [ObservableProperty]
    private bool _isTrustedAlways;

    public TrustedDeviceItem(TrustedDevice model)
    {
        DeviceId = model.DeviceId;
        DeviceName = model.DeviceName;
        Platform = model.Platform.ToUpperInvariant();
        LastSeenText = $"Last seen {model.LastSeenUtc.ToLocalTime():MMM d, HH:mm}";
        _allowClipboard = model.AllowClipboard;
        _isTrustedAlways = model.AlwaysTrust && !model.RequireApprovalPerSession;
    }
}

public sealed partial class MainViewModel : ObservableObject, IDisposable
{
    private readonly HostSessionCoordinator _coordinator;
    private readonly Dispatcher _dispatcher;
    private readonly DispatcherTimer _qrTimer;
    private readonly DispatcherTimer _feedbackTimer;
    private DateTimeOffset? _qrExpiresAtUtc;

    public event Action<bool>? ThemeApplied;
    public event Action<ActiveSessionInfo?>? ActiveSessionBannerChanged;
    public event Action<TrayVisualState, string>? TrayVisualUpdateRequested;

    [ObservableProperty] private string _hostDeviceId = string.Empty;
    [ObservableProperty] private string _deviceName = string.Empty;
    [ObservableProperty] private bool _remoteAccessEnabled = true;
    [ObservableProperty] private string _signalingStatusText = "Offline (LAN Discovery Ready)";
    [ObservableProperty] private bool _isSignalingConnected;
    [ObservableProperty] private string _hardwareEncoderSummary = "Detecting...";

    [ObservableProperty] private bool _hasActiveSession;
    [ObservableProperty] private string _activeSessionTitle = "No active remote session";
    [ObservableProperty] private string _activeSessionDetails = string.Empty;

    // Pairing view state
    [ObservableProperty] private bool _isPairingVisible;
    [ObservableProperty] private BitmapImage? _qrCodeImage;
    [ObservableProperty] private string _manualPairCode = string.Empty;
    [ObservableProperty] private string _pairingCountdownText = string.Empty;
    private string _lastPairingQrUri = string.Empty;

    // Settings
    [ObservableProperty] private int _selectedMonitorOptionIndex;  // 0=Primary Display, 1..N=MonitorEnumerator index
    [ObservableProperty] private int _selectedResolutionIndex;     // 0=1080p (v1 target), 1=720p, 2=1440p (Optional), 3=4K (Optional)
    [ObservableProperty] private int _selectedFpsIndex;            // 0=60fps, 1=30fps
    [ObservableProperty] private int _selectedBitrateIndex = 2;    // 0=4M, 1=8M, 2=10M, 3=16M, 4=25M
    [ObservableProperty] private int _selectedCodecIndex;          // 0=H264 (v1 mandatory), 1=HEVC (Optional)
    [ObservableProperty] private int _selectedBackendIndex;        // 0=Auto, 1=AMD AMF, 2=NVIDIA NVENC, 3=Intel QSV, 4=Software MFT
    [ObservableProperty] private int _selectedConnectivityModeIndex; // 0=LanOnly, 1=LocalDev, 2=CloudStaging, 3=Production
    [ObservableProperty] private int _selectedIdleTimeoutIndex;    // 0=Never, 1=5m, 2=15m, 3=30m
    [ObservableProperty] private bool _captureCursor = true;
    [ObservableProperty] private bool _allowRemoteInput = true;
    [ObservableProperty] private bool _adaptiveQuality = true;
    [ObservableProperty] private bool _allowClipboardSync;
    [ObservableProperty] private bool _requireSessionConfirmation = true;
    [ObservableProperty] private bool _showActiveSessionBanner = true;
    [ObservableProperty] private bool _startWithWindows;
    [ObservableProperty] private string _signalingServerUrl = string.Empty;
    [ObservableProperty] private bool _isDarkTheme = true;
    [ObservableProperty] private string _actionFeedback = string.Empty;
    [ObservableProperty] private bool _hasActionFeedback;
    [ObservableProperty] private string _recentLogsText = "Waiting for diagnostic events...";
    [ObservableProperty] private string _activePresetSummary = "Smooth 1080p · 60 FPS · Auto Bitrate";

    public ObservableCollection<string> AvailableMonitors { get; } = [];
    public ObservableCollection<TrustedDeviceItem> PairedDevices { get; } = [];

    public MainViewModel(HostSessionCoordinator coordinator, Dispatcher dispatcher)
    {
        _coordinator = coordinator;
        _dispatcher = dispatcher;

        _qrTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
        _qrTimer.Tick += OnQrTimerTick;
        _feedbackTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2.2) };
        _feedbackTimer.Tick += (_, _) =>
        {
            _feedbackTimer.Stop();
            HasActionFeedback = false;
            ActionFeedback = string.Empty;
        };

        LoadFromSettings();
        RefreshMonitorsList();
        RefreshPairedDevices();
        DetectHardwareEncoders();
        RefreshLogs();

        _coordinator.SignalingStateChanged += OnSignalingStateChanged;
        _coordinator.ActiveSessionChanged += OnActiveSessionChanged;
        NetworkChange.NetworkAddressChanged += OnNetworkAddressChanged;
        OnSignalingStateChanged(_coordinator.SignalingState);
        UpdateTrayVisual();
    }

    private void LoadFromSettings()
    {
        var s = _coordinator.Settings;
        HostDeviceId = _coordinator.HostDeviceId;
        DeviceName = s.DeviceName;
        RemoteAccessEnabled = s.RemoteAccessEnabled;
        CaptureCursor = s.CaptureCursor;
        AllowRemoteInput = s.AllowRemoteInput;
        AdaptiveQuality = s.AdaptiveQuality;
        AllowClipboardSync = s.AllowClipboardSync;
        RequireSessionConfirmation = s.RequireSessionConfirmation;
        ShowActiveSessionBanner = s.ShowActiveSessionBanner;
        StartWithWindows = s.StartWithWindows || StartupRegistrationService.IsRegistered();
        SignalingServerUrl = s.SignalingServerUrl;
        IsDarkTheme = ThemeManager.ResolveIsDark(s.Theme);

        SelectedBitrateIndex = s.MaxBitrateKbps switch
        {
            <= 4_500 => 0,
            <= 8_500 => 1,
            <= 12_000 => 2,
            <= 18_000 => 3,
            _ => 4
        };
        SelectedConnectivityModeIndex = s.ConnectivityMode switch
        {
            ConnectivityEnvironment.LocalDev => 1,
            ConnectivityEnvironment.CloudStaging => 2,
            ConnectivityEnvironment.Production => 3,
            _ => 0
        };
        SelectedIdleTimeoutIndex = s.IdleTimeoutMinutes switch
        {
            >= 30 => 3,
            >= 15 => 2,
            >= 5 => 1,
            _ => 0
        };

        SelectedResolutionIndex = s.MaxResolutionHeight switch
        {
            >= 2160 => 3,
            >= 1440 => 2,
            >= 1080 => 0,
            _ => 1
        };
        SelectedFpsIndex = s.TargetFps <= 30 ? 1 : 0;
        UpdateActivePresetSummary();
        SelectedCodecIndex = s.PreferredCodec == PreferredVideoCodec.Hevc ? 1 : 0;
        SelectedBackendIndex = s.PreferredEncoderBackend switch
        {
            EncoderVendorPreference.AmdAmf => 1,
            EncoderVendorPreference.NvidiaNvenc => 2,
            EncoderVendorPreference.IntelQsv => 3,
            EncoderVendorPreference.SoftwareMft => 4,
            _ => 0
        };
    }

    private void DetectHardwareEncoders()
    {
        Task.Run(() =>
        {
            try
            {
                var list = EncoderDiscovery.EnumerateAvailableEncoders();
                var hw = list.FirstOrDefault(e => e.IsHardware);
                string summary = hw is not null
                    ? $"Hardware Ready: {hw.FriendlyName} ({hw.Codec})"
                    : list.FirstOrDefault()?.FriendlyName is string sw
                        ? $"Software Fallback: {sw}"
                        : "No H.264/HEVC encoder found";

                _dispatcher.Invoke(() => HardwareEncoderSummary = summary);
            }
            catch
            {
                _dispatcher.Invoke(() => HardwareEncoderSummary = "Media Foundation ready");
            }
        });
    }

    public void RefreshPairedDevices()
    {
        PairedDevices.Clear();
        foreach (var dev in _coordinator.TrustStore.GetTrustedDevices())
        {
            PairedDevices.Add(new TrustedDeviceItem(dev));
        }
    }

    [RelayCommand]
    private void ToggleRemoteAccess()
    {
        RemoteAccessEnabled = !RemoteAccessEnabled;
    }

    partial void OnRemoteAccessEnabledChanged(bool value)
    {
        var s = _coordinator.Settings;
        if (s.RemoteAccessEnabled == value) return;
        s.RemoteAccessEnabled = value;
        _ = Task.Run(() => s.Save());
        if (!value)
            _ = _coordinator.TerminateActiveSessionAsync();
        UpdateTrayVisual();
    }

    partial void OnIsDarkThemeChanged(bool value)
    {
        var next = value ? AppThemeMode.Dark : AppThemeMode.Light;
        var s = _coordinator.Settings;
        if (s.Theme != next)
        {
            s.Theme = next;
            _ = Task.Run(() => s.Save());
        }
        ThemeApplied?.Invoke(value);
    }

    partial void OnStartWithWindowsChanged(bool value)
    {
        var s = _coordinator.Settings;
        if (s.StartWithWindows == value) return;
        s.StartWithWindows = value;
        _ = Task.Run(() =>
        {
            s.Save();
            StartupRegistrationService.SetStartWithWindows(value);
        });
    }

    partial void OnAllowRemoteInputChanged(bool value)
    {
        var s = _coordinator.Settings;
        if (s.AllowRemoteInput != value)
        {
            s.AllowRemoteInput = value;
            _ = Task.Run(() => s.Save());
        }
        if (!value)
        {
            _coordinator.ReleaseAllInputs();
            if (HasActiveSession)
                ShowFeedback("View-only mode enabled (input locked)");
        }
        else if (HasActiveSession)
        {
            ShowFeedback("Remote control input unlocked");
        }
    }

    [RelayCommand]
    private void RefreshMonitors()
    {
        RefreshMonitorsList();
        ShowFeedback($"Detected {Math.Max(1, AvailableMonitors.Count - 1)} display(s)");
    }

    private void RefreshMonitorsList()
    {
        AvailableMonitors.Clear();
        AvailableMonitors.Add("Primary Display (Auto)");
        try
        {
            var monitors = MonitorEnumerator.GetMonitors();
            foreach (var m in monitors)
            {
                string tag = m.IsPrimary ? " · Primary" : string.Empty;
                AvailableMonitors.Add($"Display {m.Index + 1}: {m.Width}×{m.Height}{tag}");
            }
            int saved = _coordinator.Settings.SelectedMonitorIndex;
            SelectedMonitorOptionIndex = (saved >= 0 && saved < monitors.Count) ? saved + 1 : 0;
        }
        catch
        {
            SelectedMonitorOptionIndex = 0;
        }
    }

    [RelayCommand]
    private void ApplyQualityPreset(string preset)
    {
        switch (preset)
        {
            case "smooth":
                SelectedResolutionIndex = 0; // 1080p
                SelectedFpsIndex = 0;        // 60 FPS
                SelectedBitrateIndex = 2;    // 10 Mbps
                AdaptiveQuality = true;
                break;
            case "balanced":
                SelectedResolutionIndex = 0; // 1080p
                SelectedFpsIndex = 1;        // 30 FPS
                SelectedBitrateIndex = 1;    // 8 Mbps
                AdaptiveQuality = true;
                break;
            case "datasaver":
                SelectedResolutionIndex = 1; // 720p
                SelectedFpsIndex = 1;        // 30 FPS
                SelectedBitrateIndex = 0;    // 4 Mbps
                AdaptiveQuality = true;
                break;
        }
        SavePreferences();
        ShowFeedback($"Preset applied: {ActivePresetSummary}");
    }

    private void UpdateActivePresetSummary()
    {
        string res = SelectedResolutionIndex switch { 3 => "4K", 2 => "1440p", 1 => "720p", _ => "1080p" };
        string fps = SelectedFpsIndex == 1 ? "30 FPS" : "60 FPS";
        string cap = SelectedBitrateIndex switch { 0 => "4 Mbps", 1 => "8 Mbps", 3 => "16 Mbps", 4 => "25 Mbps", _ => "10 Mbps" };
        ActivePresetSummary = AdaptiveQuality ? $"{res} · {fps} · Auto ({cap} max)" : $"{res} · {fps} · Fixed ({cap})";
    }

    [RelayCommand]
    private void SavePreferences()
    {
        var s = _coordinator.Settings;
        s.DeviceName = string.IsNullOrWhiteSpace(DeviceName) ? Environment.MachineName : DeviceName.Trim();
        s.SelectedMonitorIndex = SelectedMonitorOptionIndex > 0 ? SelectedMonitorOptionIndex - 1 : -1;
        s.MaxResolutionHeight = SelectedResolutionIndex switch
        {
            3 => 2160,
            2 => 1440,
            1 => 720,
            _ => 1080
        };
        s.TargetFps = SelectedFpsIndex == 1 ? 30 : 60;
        s.MaxBitrateKbps = SelectedBitrateIndex switch
        {
            0 => 4_000,
            1 => 8_000,
            3 => 16_000,
            4 => 25_000,
            _ => 10_000
        };
        s.PreferredCodec = SelectedCodecIndex == 1 ? PreferredVideoCodec.Hevc : PreferredVideoCodec.H264;
        s.PreferredEncoderBackend = SelectedBackendIndex switch
        {
            1 => EncoderVendorPreference.AmdAmf,
            2 => EncoderVendorPreference.NvidiaNvenc,
            3 => EncoderVendorPreference.IntelQsv,
            4 => EncoderVendorPreference.SoftwareMft,
            _ => EncoderVendorPreference.Auto
        };
        s.ConnectivityMode = SelectedConnectivityModeIndex switch
        {
            1 => ConnectivityEnvironment.LocalDev,
            2 => ConnectivityEnvironment.CloudStaging,
            3 => ConnectivityEnvironment.Production,
            _ => ConnectivityEnvironment.LanOnly
        };
        s.IdleTimeoutMinutes = SelectedIdleTimeoutIndex switch
        {
            1 => 5,
            2 => 15,
            3 => 30,
            _ => 0
        };
        s.CaptureCursor = CaptureCursor;
        s.AllowRemoteInput = AllowRemoteInput;
        s.AdaptiveQuality = AdaptiveQuality;
        s.AllowClipboardSync = AllowClipboardSync;
        s.RequireSessionConfirmation = RequireSessionConfirmation;
        s.ShowActiveSessionBanner = ShowActiveSessionBanner;
        s.SignalingServerUrl = SignalingServerUrl.Trim();
        _coordinator.ApplyActiveQualitySettings();
        UpdateActivePresetSummary();
        _ = Task.Run(() => s.Save());
        ShowFeedback("Settings saved");
    }

    [RelayCommand]
    private async Task ReconnectSignalingAsync()
    {
        SavePreferences();
        try
        {
            await _coordinator.ReconnectSignalingAsync();
            ShowFeedback(_coordinator.Settings.ConnectivityMode == ConnectivityEnvironment.LanOnly
                ? "LAN-Only mode active (signaling offline)"
                : "Signaling reconnect triggered");
        }
        catch (Exception ex)
        {
            ShowFeedback(ex.Message);
        }
    }

    private void ShowFeedback(string message)
    {
        ActionFeedback = message;
        HasActionFeedback = true;
        _feedbackTimer.Stop();
        _feedbackTimer.Start();
    }

    [RelayCommand]
    private void GeneratePairingQr()
    {
        var offer = _coordinator.GenerateQrPairingOffer();
        _lastPairingQrUri = offer.QrUri;
        ManualPairCode = $"{offer.ManualPairCode[..3]} {offer.ManualPairCode[3..]}";
        _qrExpiresAtUtc = offer.ExpiresAtUtc;

        using var gen = new QRCodeGenerator();
        using var data = gen.CreateQrCode(offer.QrUri, QRCodeGenerator.ECCLevel.M);
        var pngQr = new PngByteQRCode(data);
        byte[] pngBytes = pngQr.GetGraphic(8);

        var bmp = new BitmapImage();
        bmp.BeginInit();
        bmp.CacheOption = BitmapCacheOption.OnLoad;
        bmp.StreamSource = new MemoryStream(pngBytes);
        bmp.EndInit();
        bmp.Freeze();

        QrCodeImage = bmp;
        IsPairingVisible = true;
        UpdateCountdown();
        _qrTimer.Start();
    }

    [RelayCommand]
    private void ClosePairing()
    {
        _qrTimer.Stop();
        IsPairingVisible = false;
    }

    [RelayCommand]
    private async Task RevokeDeviceAsync(string deviceId)
    {
        await _coordinator.RevokeDeviceAsync(deviceId);
        RefreshPairedDevices();
    }

    [RelayCommand]
    private async Task TerminateSessionAsync()
    {
        await _coordinator.TerminateActiveSessionAsync();
    }

    [RelayCommand]
    private async Task EmergencyDisconnectAsync()
    {
        RemoteAccessEnabled = false;
        await _coordinator.EmergencyDisconnectAllAsync();
        UpdateTrayVisual();
    }

    [RelayCommand]
    private void CopyDeviceId()
    {
        try
        {
            Clipboard.SetText(HostDeviceId);
            ShowFeedback("PC ID copied");
        }
        catch { }
    }

    [RelayCommand]
    private void CopyPairingUri()
    {
        if (string.IsNullOrWhiteSpace(_lastPairingQrUri)) return;
        try
        {
            Clipboard.SetText(_lastPairingQrUri);
            ShowFeedback("Pairing URI copied");
        }
        catch { }
    }

    [RelayCommand]
    private void ForceKeyframe()
    {
        _coordinator.RequestActiveSessionKeyframe();
        ShowFeedback("Video keyframe requested");
    }

    [RelayCommand]
    private void ReleaseStuckKeys()
    {
        _coordinator.ReleaseAllInputs();
        ShowFeedback("All held keys/buttons released");
    }

    [RelayCommand]
    private void RefreshLogs()
    {
        string text = DiagnosticsLogger.ExportRecentText(40);
        RecentLogsText = string.IsNullOrWhiteSpace(text) ? "No diagnostic log entries recorded yet." : text;
    }

    [RelayCommand]
    private void OpenLogsFolder()
    {
        try
        {
            string logDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "AnyRemote",
                "logs");
            Directory.CreateDirectory(logDir);
            Process.Start(new ProcessStartInfo("explorer.exe", logDir) { UseShellExecute = true });
        }
        catch { }
    }

    [RelayCommand]
    private void CopyDiagnosticsLog()
    {
        try
        {
            string logText = DiagnosticsLogger.ExportRecentText(250);
            Clipboard.SetText(string.IsNullOrWhiteSpace(logText) ? "No diagnostic log entries recorded yet." : logText);
            ShowFeedback("Diagnostics copied");
        }
        catch { }
    }

    public void UpdateDeviceClipboardPermission(TrustedDeviceItem item)
    {
        var dev = _coordinator.TrustStore.FindActiveDevice(item.DeviceId);
        if (dev is null || dev.AllowClipboard == item.AllowClipboard) return;
        dev.AllowClipboard = item.AllowClipboard;
        _ = Task.Run(() => _coordinator.TrustStore.AddOrUpdateTrustedDevice(dev));
    }

    public void UpdateDeviceTrust(TrustedDeviceItem item)
    {
        var dev = _coordinator.TrustStore.FindActiveDevice(item.DeviceId);
        bool nextAlwaysTrust = item.IsTrustedAlways;
        bool nextRequirePerSession = !item.IsTrustedAlways;
        if (dev is null || (dev.AlwaysTrust == nextAlwaysTrust && dev.RequireApprovalPerSession == nextRequirePerSession))
            return;

        dev.AlwaysTrust = nextAlwaysTrust;
        dev.RequireApprovalPerSession = nextRequirePerSession;
        _ = Task.Run(() => _coordinator.TrustStore.AddOrUpdateTrustedDevice(dev));
        ShowFeedback(nextAlwaysTrust
            ? $"{item.DeviceName} trusted — connects without prompt"
            : $"{item.DeviceName} will ask before each session");
    }

    private void OnQrTimerTick(object? sender, EventArgs e) => UpdateCountdown();

    private void UpdateCountdown()
    {
        if (_qrExpiresAtUtc is null) return;
        var rem = _qrExpiresAtUtc.Value - DateTimeOffset.UtcNow;
        if (rem <= TimeSpan.Zero)
        {
            _qrTimer.Stop();
            PairingCountdownText = "Expired — tap Regenerate";
            return;
        }
        PairingCountdownText = $"Expires in {(int)rem.TotalSeconds}s";
    }

    private void OnNetworkAddressChanged(object? sender, EventArgs e)
    {
        OnSignalingStateChanged(_coordinator.SignalingState);
    }

    private void OnSignalingStateChanged(SignalingConnectionState state)
    {
        _dispatcher.InvokeAsync(() =>
        {
            IsSignalingConnected = state == SignalingConnectionState.Connected;
            string? lanIp = MdnsAdvertiser.GetPrimaryLanIpv4()?.ToString();
            string lanLabel = lanIp is not null ? $"LAN {lanIp}" : "No Active LAN IP";
            SignalingStatusText = state switch
            {
                SignalingConnectionState.Connected => $"Connected to Signaling • {lanLabel}",
                SignalingConnectionState.Connecting => $"Connecting to Signaling ({lanLabel})...",
                SignalingConnectionState.Authenticating => "Authenticating Ed25519 identity...",
                _ => $"LAN Ready ({lanLabel}) • Signaling Offline"
            };
        });
    }

    private void OnActiveSessionChanged(ActiveSessionInfo? info)
    {
        _dispatcher.InvokeAsync(() =>
        {
            if (info is null)
            {
                HasActiveSession = false;
                ActiveSessionTitle = "No active remote session";
                ActiveSessionDetails = string.Empty;
                ActiveSessionBannerChanged?.Invoke(null);
            }
            else
            {
                HasActiveSession = true;
                ActiveSessionTitle = $"Connected: {info.ClientName}";
                string pathStr = info.PathKind switch
                {
                    SessionPathKind.LanDirect => "LAN Direct",
                    SessionPathKind.P2PDirect => "P2P Direct",
                    SessionPathKind.TurnRelay => "Encrypted Relay",
                    _ => "Connecting"
                };
                ActiveSessionDetails =
                    $"{pathStr}  •  {info.Width}×{info.Height} @ {info.Fps} FPS  •  {info.BitrateKbps / 1000.0:F1} Mbps  •  {info.RttMs} ms";
                ActiveSessionBannerChanged?.Invoke(ShowActiveSessionBanner ? info : null);
            }
            UpdateTrayVisual();
        });
    }

    private void UpdateTrayVisual()
    {
        TrayVisualState state = HasActiveSession
            ? TrayVisualState.ActiveSession
            : RemoteAccessEnabled
                ? TrayVisualState.Ready
                : TrayVisualState.Disabled;

        string tooltip = state switch
        {
            TrayVisualState.ActiveSession => $"AnyRemote ({HostDeviceId}) — {ActiveSessionTitle}",
            TrayVisualState.Disabled => $"AnyRemote ({HostDeviceId}) — Remote Access Disabled",
            _ => $"AnyRemote ({HostDeviceId}) — Ready"
        };

        TrayVisualUpdateRequested?.Invoke(state, tooltip);
    }

    public void Dispose()
    {
        _qrTimer.Stop();
        _feedbackTimer.Stop();
        NetworkChange.NetworkAddressChanged -= OnNetworkAddressChanged;
        _coordinator.SignalingStateChanged -= OnSignalingStateChanged;
        _coordinator.ActiveSessionChanged -= OnActiveSessionChanged;
    }
}
