namespace AnyRemote.Core.Adaptive;

public sealed record StreamProfile(
    int Width,
    int Height,
    int TargetFps,
    int BitrateKbps);

public sealed record NetworkMetrics(
    double PacketLossPercent,
    double RttMs,
    double JitterMs,
    DateTimeOffset TimestampUtc);

/// <summary>
/// AIMD (Additive Increase, Multiplicative Decrease) adaptive bitrate and resolution controller.
/// Preserves monitor aspect ratio while stepping cleanly across 4K, 1440p, 1080p, 720p, and 540p.
/// </summary>
public sealed class AbrController
{
    private static readonly int[] HeightLadder = [540, 720, 1080, 1440, 2160];

    private readonly int _nativeWidth;
    private readonly int _nativeHeight;
    private int[] _effectiveLadder = [540, 720, 1080, 1440, 2160];
    private int _maxUserHeight;
    private int _maxUserFps;
    private int _maxUserBitrateKbps;
    private bool _autoAdapt;

    private int _currentHeightIndex;
    private int _currentBitrateKbps;
    private int _currentFps;
    private DateTimeOffset? _lowBitrateSince;
    private DateTimeOffset? _healthySince;

    public AbrController(
        int nativeWidth,
        int nativeHeight,
        int maxUserHeight = 1080,
        int maxUserFps = 60,
        int maxUserBitrateKbps = 12_000,
        bool autoAdapt = true)
    {
        _nativeWidth = Math.Max(640, nativeWidth);
        _nativeHeight = Math.Max(480, nativeHeight);
        UpdateUserLimits(maxUserHeight, maxUserFps, maxUserBitrateKbps, autoAdapt);
    }

    public StreamProfile CurrentProfile
    {
        get
        {
            int targetH = _effectiveLadder[Math.Clamp(_currentHeightIndex, 0, _effectiveLadder.Length - 1)];
            int targetW = ComputeAspectPreservingEvenWidth(_nativeWidth, _nativeHeight, targetH);
            targetH = MakeEven(targetH);
            return new StreamProfile(targetW, targetH, _currentFps, _currentBitrateKbps);
        }
    }

    public void UpdateUserLimits(int maxUserHeight, int maxUserFps, int maxUserBitrateKbps, bool autoAdapt)
    {
        _maxUserHeight = Math.Clamp(maxUserHeight, 540, 2160);
        _maxUserFps = Math.Clamp(maxUserFps, 15, 120);
        _maxUserBitrateKbps = Math.Clamp(maxUserBitrateKbps, 800, 50_000);
        _autoAdapt = autoAdapt;

        int cappedNative = Math.Min(_maxUserHeight, _nativeHeight);
        var ladder = HeightLadder.Where(h => h <= cappedNative).ToList();
        if (ladder.Count == 0 || ladder[^1] != MakeEven(cappedNative))
        {
            if (cappedNative >= 540)
                ladder.Add(MakeEven(cappedNative));
            else if (ladder.Count == 0)
                ladder.Add(MakeEven(cappedNative));
        }
        _effectiveLadder = [.. ladder];

        _currentHeightIndex = _effectiveLadder.Length - 1;
        _currentFps = _maxUserFps;
        _currentBitrateKbps = Math.Min(_maxUserBitrateKbps, RecommendedStartBitrateKbps(_effectiveLadder[_currentHeightIndex]));
        _lowBitrateSince = null;
        _healthySince = null;
    }

    public StreamProfile OnNetworkSample(NetworkMetrics sample)
    {
        if (!_autoAdapt)
        {
            _currentHeightIndex = _effectiveLadder.Length - 1;
            _currentFps = _maxUserFps;
            _currentBitrateKbps = _maxUserBitrateKbps;
            return CurrentProfile;
        }

        bool severeCongestion = sample.PacketLossPercent > 5.0 || sample.RttMs > 180.0;
        bool mildCongestion = sample.PacketLossPercent > 2.0 || sample.RttMs > 95.0;

        if (severeCongestion || mildCongestion)
        {
            _healthySince = null;
            double factor = severeCongestion ? 0.65 : 0.78;
            _currentBitrateKbps = Math.Max(800, (int)(_currentBitrateKbps * factor));

            if (_currentBitrateKbps < MinBitrateForHeight(_effectiveLadder[_currentHeightIndex]))
            {
                _lowBitrateSince ??= sample.TimestampUtc;
                if ((sample.TimestampUtc - _lowBitrateSince.Value).TotalSeconds >= 3.0)
                {
                    if (_currentHeightIndex > 0)
                    {
                        _currentHeightIndex--;
                        _lowBitrateSince = null;
                    }
                    else if (_currentFps > 30)
                    {
                        _currentFps = 30;
                        _lowBitrateSince = null;
                    }
                }
            }
        }
        else if (sample.PacketLossPercent < 0.5 && sample.RttMs < 75.0)
        {
            _lowBitrateSince = null;
            _healthySince ??= sample.TimestampUtc;

            // Smooth additive increase (+12% per sample up to user cap)
            _currentBitrateKbps = Math.Min(_maxUserBitrateKbps, Math.Max(_currentBitrateKbps + 250, (int)(_currentBitrateKbps * 1.12)));

            if ((sample.TimestampUtc - _healthySince.Value).TotalSeconds >= 5.0)
            {
                if (_currentFps < _maxUserFps)
                {
                    _currentFps = _maxUserFps;
                    _healthySince = sample.TimestampUtc;
                }
                else
                {
                    int maxIdx = _effectiveLadder.Length - 1;
                    if (_currentHeightIndex < maxIdx &&
                        _currentBitrateKbps >= UpgradeBitrateForHeight(_effectiveLadder[_currentHeightIndex + 1]))
                    {
                        _currentHeightIndex++;
                        _healthySince = sample.TimestampUtc;
                    }
                }
            }
        }

        return CurrentProfile;
    }

    public static int ComputeAspectPreservingEvenWidth(int nativeW, int nativeH, int targetH)
    {
        double aspect = (double)nativeW / Math.Max(1, nativeH);
        int rawW = (int)Math.Round(targetH * aspect);
        return MakeEven(Math.Max(320, rawW));
    }

    private static int MakeEven(int val) => val % 2 == 0 ? val : val - 1;

    private static int RecommendedStartBitrateKbps(int height) => height switch
    {
        >= 2160 => 22_000,
        >= 1440 => 14_000,
        >= 1080 => 8_000,
        >= 720 => 4_000,
        _ => 1_800
    };

    private static int MinBitrateForHeight(int height) => height switch
    {
        >= 2160 => 12_000,
        >= 1440 => 6_500,
        >= 1080 => 3_200,
        >= 720 => 1_500,
        _ => 700
    };

    private static int UpgradeBitrateForHeight(int nextHeight) => nextHeight switch
    {
        >= 2160 => 18_000,
        >= 1440 => 10_500,
        >= 1080 => 5_200,
        >= 720 => 2_400,
        _ => 1_200
    };
}
