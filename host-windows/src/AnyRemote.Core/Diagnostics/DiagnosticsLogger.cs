using System.Collections.Concurrent;

namespace AnyRemote.Core.Diagnostics;

public enum DiagnosticsLevel
{
    Debug,
    Info,
    Warning,
    Error
}

public enum DiagnosticsCategory
{
    General,
    Connection,
    Capture,
    Encoder,
    Input,
    Security
}

public sealed record DiagnosticEntry(
    DateTimeOffset TimestampUtc,
    DiagnosticsLevel Level,
    DiagnosticsCategory Category,
    string Message,
    string? Detail = null)
{
    public string FormatLine()
        => Detail is null
            ? $"[{TimestampUtc:yyyy-MM-dd HH:mm:ss.fff}] [{Level}] [{Category}] {Message}"
            : $"[{TimestampUtc:yyyy-MM-dd HH:mm:ss.fff}] [{Level}] [{Category}] {Message} | {Detail}";
}

/// <summary>
/// Thread-safe structured diagnostics logger with a bounded in-memory ring buffer
/// and optional rotating local log file sink.
/// </summary>
public static class DiagnosticsLogger
{
    private const int MaxBufferedEntries = 500;
    private static readonly ConcurrentQueue<DiagnosticEntry> RingBuffer = new();
    private static readonly Lock FileGate = new();
    private static string? _logFilePath;

    public static event Action<DiagnosticEntry>? EntryLogged;

    public static void EnableDefaultFileSink(string? customPath = null)
    {
        _logFilePath = customPath ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "AnyRemote",
            "logs",
            "anyremote-host.log");

        Directory.CreateDirectory(Path.GetDirectoryName(_logFilePath)!);
    }

    public static void Info(DiagnosticsCategory category, string message, string? detail = null)
        => Log(DiagnosticsLevel.Info, category, message, detail);

    public static void Warning(DiagnosticsCategory category, string message, string? detail = null)
        => Log(DiagnosticsLevel.Warning, category, message, detail);

    public static void Error(DiagnosticsCategory category, string message, Exception? ex = null)
        => Log(DiagnosticsLevel.Error, category, message, ex?.ToString());

    public static void Error(DiagnosticsCategory category, string message, string? detail)
        => Log(DiagnosticsLevel.Error, category, message, detail);

    public static void Debug(DiagnosticsCategory category, string message, string? detail = null)
        => Log(DiagnosticsLevel.Debug, category, message, detail);

    public static void Log(DiagnosticsLevel level, DiagnosticsCategory category, string message, string? detail = null)
    {
        var entry = new DiagnosticEntry(DateTimeOffset.UtcNow, level, category, message, detail);
        RingBuffer.Enqueue(entry);
        while (RingBuffer.Count > MaxBufferedEntries && RingBuffer.TryDequeue(out _)) { }

        if (_logFilePath is not null)
        {
            try
            {
                lock (FileGate)
                {
                    // Rotate log cleanly if it exceeds 5 MB
                    var info = new FileInfo(_logFilePath);
                    if (info.Exists && info.Length > 5 * 1024 * 1024)
                    {
                        string rotated = _logFilePath + ".1";
                        File.Move(_logFilePath, rotated, overwrite: true);
                    }
                    File.AppendAllText(_logFilePath, entry.FormatLine() + Environment.NewLine);
                }
            }
            catch
            {
                // Logging must never crash capture/encoding loops
            }
        }

        EntryLogged?.Invoke(entry);
    }

    public static IReadOnlyList<DiagnosticEntry> GetRecentEntries(DiagnosticsCategory? filter = null)
    {
        var all = RingBuffer.ToArray();
        return filter is null ? all : all.Where(e => e.Category == filter.Value).ToArray();
    }

    public static string ExportRecentText(int maxLines = 200)
    {
        var lines = RingBuffer.ToArray().TakeLast(maxLines).Select(e => e.FormatLine());
        return string.Join(Environment.NewLine, lines);
    }
}
