using System.Windows;
using System.Windows.Media;
using AnyRemote.Core.Config;
using Microsoft.Win32;

namespace AnyRemote.TrayApp.Themes;

public static class ThemeManager
{
    public static bool ResolveIsDark(AppThemeMode mode) => mode switch
    {
        AppThemeMode.Dark => true,
        AppThemeMode.Light => false,
        _ => IsWindowsDarkMode()
    };

    public static void ApplyTheme(ResourceDictionary resources, bool isDark)
    {
        if (isDark)
        {
            SetBrush(resources, "BgCanvasBrush", "#0B0E14");
            SetBrush(resources, "BgCardBrush", "#141923");
            SetBrush(resources, "BgElevatedBrush", "#1B2230");
            SetBrush(resources, "BgCardHoverBrush", "#242D40");
            SetBrush(resources, "BorderSubtleBrush", "#242E42");
            SetBrush(resources, "TextPrimaryBrush", "#F1F5F9");
            SetBrush(resources, "TextSecondaryBrush", "#94A3B8");
            SetBrush(resources, "AccentBrush", "#4F6EF7");
            SetBrush(resources, "AccentHoverBrush", "#3B5BDB");
            SetBrush(resources, "AccentSoftBrush", "#1E293B");
            SetBrush(resources, "OnlineBrush", "#22C55E");
            SetBrush(resources, "DangerBrush", "#EF4444");
            SetBrush(resources, "DangerHoverBrush", "#DC2626");
            SetBrush(resources, "WarningBrush", "#F59E0B");
            SetBrush(resources, "ToggleOffBrush", "#334155");
            SetBrush(resources, "ScrollThumbBrush", "#475569");
        }
        else
        {
            SetBrush(resources, "BgCanvasBrush", "#F6F8FC");
            SetBrush(resources, "BgCardBrush", "#FFFFFF");
            SetBrush(resources, "BgElevatedBrush", "#F1F5F9");
            SetBrush(resources, "BgCardHoverBrush", "#E2E8F0");
            SetBrush(resources, "BorderSubtleBrush", "#E2E8F0");
            SetBrush(resources, "TextPrimaryBrush", "#0F172A");
            SetBrush(resources, "TextSecondaryBrush", "#64748B");
            SetBrush(resources, "AccentBrush", "#4F6EF7");
            SetBrush(resources, "AccentHoverBrush", "#3B5BDB");
            SetBrush(resources, "AccentSoftBrush", "#EEF2FF");
            SetBrush(resources, "OnlineBrush", "#16A34A");
            SetBrush(resources, "DangerBrush", "#DC2626");
            SetBrush(resources, "DangerHoverBrush", "#B91C1C");
            SetBrush(resources, "WarningBrush", "#D97706");
            SetBrush(resources, "ToggleOffBrush", "#CBD5E1");
            SetBrush(resources, "ScrollThumbBrush", "#94A3B8");
        }
    }

    private static void SetBrush(ResourceDictionary res, string key, string hex)
    {
        var color = (Color)ColorConverter.ConvertFromString(hex);
        res[key] = new SolidColorBrush(color);
    }

    private static bool IsWindowsDarkMode()
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize");
            object? val = key?.GetValue("AppsUseLightTheme");
            return val is int i && i == 0;
        }
        catch
        {
            return true;
        }
    }
}
