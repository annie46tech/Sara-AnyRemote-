using System.Net;
using System.Net.Sockets;
using System.Text.Json;

namespace AnyRemote.Core.Config;

public enum PreferredVideoCodec
{
    H264,
    Hevc
}

public enum EncoderVendorPreference
{
    Auto,
    NvidiaNvenc,
    AmdAmf,
    IntelQsv,
    MicrosoftDx12,
    SoftwareMft
}

public enum AppThemeMode
{
    System,
    Dark,
    Light
}

public enum ConnectivityEnvironment
{
    LocalDev,
    LanOnly,
    CloudStaging,
    Production
}

public sealed class HostSettings
{
    private static readonly JsonSerializerOptions JsonOpts = new() { WriteIndented = true };

    public string DeviceName { get; set; } = Environment.MachineName;
    public bool RemoteAccessEnabled { get; set; } = true;
    public bool StartWithWindows { get; set; } = false;
    public int MaxResolutionHeight { get; set; } = 1080;
    public int TargetFps { get; set; } = 60;
    public int MaxBitrateKbps { get; set; } = 10_000;
    public int SelectedMonitorIndex { get; set; } = -1;
    public bool CaptureCursor { get; set; } = true;
    public bool AdaptiveQuality { get; set; } = true;
    public PreferredVideoCodec PreferredCodec { get; set; } = PreferredVideoCodec.H264;
    public EncoderVendorPreference PreferredEncoderBackend { get; set; } = EncoderVendorPreference.Auto;
    public bool AllowRemoteInput { get; set; } = true;
    public bool AllowClipboardSync { get; set; } = false;
    public bool RequireSessionConfirmation { get; set; } = true;
    public bool ShowActiveSessionBanner { get; set; } = true;
    public int IdleTimeoutMinutes { get; set; } = 0;
    public AppThemeMode Theme { get; set; } = AppThemeMode.Dark;
    public ConnectivityEnvironment ConnectivityMode { get; set; } = ConnectivityEnvironment.LanOnly;
    public string SignalingServerUrl { get; set; } = "wss://signal.anyremote.local:8443/ws";
    public List<string> FallbackStunUrls { get; set; } = [];

    /// <summary>
    /// Resolves the outbound signaling URL for the selected environment profile.
    /// Enforces wss:// TLS on staging/production endpoints while keeping LanOnly offline.
    /// </summary>
    public string? ResolveEffectiveSignalingUrl()
    {
        if (ConnectivityMode == ConnectivityEnvironment.LanOnly)
            return null;

        string candidate = SignalingServerUrl.Trim();
        if (string.IsNullOrEmpty(candidate))
            return ConnectivityMode == ConnectivityEnvironment.LocalDev ? "ws://127.0.0.1:8787/ws" : null;

        if (!Uri.TryCreate(candidate, UriKind.Absolute, out Uri? uri))
            return null;

        if (uri.Host.EndsWith(".local", StringComparison.OrdinalIgnoreCase))
            return null;

        bool isLocalOrPrivateLan = IsLoopbackOrPrivateLanHost(uri.Host);
        if (ConnectivityMode is ConnectivityEnvironment.CloudStaging or ConnectivityEnvironment.Production)
        {
            if (!string.Equals(uri.Scheme, "wss", StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException($"Secure wss:// is required for {ConnectivityMode} signaling URL.");
        }
        else if (!string.Equals(uri.Scheme, "wss", StringComparison.OrdinalIgnoreCase) &&
                 !(string.Equals(uri.Scheme, "ws", StringComparison.OrdinalIgnoreCase) && isLocalOrPrivateLan))
        {
            throw new InvalidOperationException("Plaintext ws:// signaling is permitted only for loopback or private LAN addresses in LocalDev mode.");
        }

        return candidate;
    }

    private static bool IsLoopbackOrPrivateLanHost(string host)
    {
        if (string.Equals(host, "localhost", StringComparison.OrdinalIgnoreCase))
            return true;

        if (!IPAddress.TryParse(host, out IPAddress? ip))
            return false;

        if (IPAddress.IsLoopback(ip))
            return true;

        if (ip.AddressFamily == AddressFamily.InterNetwork)
        {
            byte[] b = ip.GetAddressBytes();
            if (b[0] == 10) return true;                                  // 10.0.0.0/8 (RFC 1918)
            if (b[0] == 172 && b[1] >= 16 && b[1] <= 31) return true;     // 172.16.0.0/12 (RFC 1918)
            if (b[0] == 192 && b[1] == 168) return true;                  // 192.168.0.0/16 (RFC 1918)
            if (b[0] == 169 && b[1] == 254) return true;                  // 169.254.0.0/16 (Link-local)
            if (b[0] == 100 && b[1] >= 64 && b[1] <= 127) return true;    // 100.64.0.0/10 (Private mesh/CGNAT)
        }

        return false;
    }

    public static string DefaultPath => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "AnyRemote",
        "settings.json");

    public static HostSettings Load(string? path = null)
    {
        string target = path ?? DefaultPath;
        if (!File.Exists(target))
            return new HostSettings();

        try
        {
            string json = File.ReadAllText(target);
            return JsonSerializer.Deserialize<HostSettings>(json, JsonOpts) ?? new HostSettings();
        }
        catch
        {
            return new HostSettings();
        }
    }

    public void Save(string? path = null)
    {
        string target = path ?? DefaultPath;
        Directory.CreateDirectory(Path.GetDirectoryName(target)!);
        File.WriteAllText(target, JsonSerializer.Serialize(this, JsonOpts));
    }
}
