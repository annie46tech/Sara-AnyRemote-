namespace AnyRemote.Core.Security;

/// <summary>
/// Rejects replayed signaling envelopes using a bounded timestamp skew window
/// and per-device seen-nonce tracking.
/// </summary>
public sealed class ReplayProtector
{
    private readonly TimeSpan _maxClockSkew;
    private readonly int _maxTrackedNonces;
    private readonly Lock _gate = new();
    private readonly Dictionary<string, DateTimeOffset> _seenKeys = new();
    private readonly Queue<string> _insertionOrder = new();

    public ReplayProtector(TimeSpan? maxClockSkew = null, int maxTrackedNonces = 4096)
    {
        _maxClockSkew = maxClockSkew ?? TimeSpan.FromSeconds(60);
        _maxTrackedNonces = Math.Max(64, maxTrackedNonces);
    }

    public bool TryAccept(string senderId, string nonceOrUniqueId, long timestampUnix, DateTimeOffset? nowOverride = null)
    {
        if (string.IsNullOrWhiteSpace(senderId) || string.IsNullOrWhiteSpace(nonceOrUniqueId))
            return false;

        DateTimeOffset now = nowOverride ?? DateTimeOffset.UtcNow;
        DateTimeOffset msgTime;
        try
        {
            msgTime = DateTimeOffset.FromUnixTimeSeconds(timestampUnix);
        }
        catch
        {
            return false;
        }

        if ((now - msgTime).Duration() > _maxClockSkew)
            return false;

        string compositeKey = $"{senderId}|{nonceOrUniqueId}";
        lock (_gate)
        {
            PruneExpiredLocked(now);
            if (_seenKeys.ContainsKey(compositeKey))
                return false;

            _seenKeys[compositeKey] = msgTime;
            _insertionOrder.Enqueue(compositeKey);
            while (_insertionOrder.Count > _maxTrackedNonces)
            {
                string oldest = _insertionOrder.Dequeue();
                _seenKeys.Remove(oldest);
            }
            return true;
        }
    }

    private void PruneExpiredLocked(DateTimeOffset now)
    {
        while (_insertionOrder.Count > 0)
        {
            string head = _insertionOrder.Peek();
            if (!_seenKeys.TryGetValue(head, out var ts) || (now - ts) > _maxClockSkew * 2)
            {
                _insertionOrder.Dequeue();
                _seenKeys.Remove(head);
            }
            else
            {
                break;
            }
        }
    }
}
