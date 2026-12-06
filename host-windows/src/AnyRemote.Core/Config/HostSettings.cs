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
    public bool AdaptiveQuality { get; set; } = true;
    public PreferredVideoCodec PreferredCodec { get; set; } = PreferredVideoCodec.H264;
    public EncoderVendorPreference PreferredEncoderBackend { get; set; } = EncoderVendorPreference.Auto;
    public bool AllowClipboardSync { get; set; } = false;
    public bool RequireSessionConfirmation { get; set; } = true;
    public bool ShowActiveSessionBanner { get; set; } = true;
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

        bool isLoopback = uri.IsLoopback || string.Equals(uri.Host, "localhost", StringComparison.OrdinalIgnoreCase);
        if (ConnectivityMode is ConnectivityEnvironment.CloudStaging or ConnectivityEnvironment.Production)
        {
            if (!string.Equals(uri.Scheme, "wss", StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException($"Secure wss:// is required for {ConnectivityMode} signaling URL.");
        }
        else if (!string.Equals(uri.Scheme, "wss", StringComparison.OrdinalIgnoreCase) &&
                 !(string.Equals(uri.Scheme, "ws", StringComparison.OrdinalIgnoreCase) && isLoopback))
        {
            throw new InvalidOperationException("Plaintext ws:// signaling is permitted only for loopback LocalDev testing.");
        }

        return candidate;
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
