using System.Text.Json;
using AnyRemote.Core.Protocol;
using Xunit;

namespace AnyRemote.Tests;

public sealed class WireProtocolTests
{
    [Fact]
    public void WireCodec_MatchesCanonicalSharedTestVectors()
    {
        string? dir = AppContext.BaseDirectory;
        string? vectorPath = null;
        for (int i = 0; i < 8 && dir is not null; i++)
        {
            string candidate = Path.Combine(dir, "shared", "protocol", "test-vectors", "wire-vectors.json");
            if (File.Exists(candidate))
            {
                vectorPath = candidate;
                break;
            }
            dir = Directory.GetParent(dir)?.FullName;
        }

        Assert.NotNull(vectorPath);
        using var doc = JsonDocument.Parse(File.ReadAllText(vectorPath!));
        var vectors = doc.RootElement.GetProperty("vectors");

        foreach (var v in vectors.EnumerateArray())
        {
            string type = v.GetProperty("type").GetString()!;
            string expectedHex = v.GetProperty("hex").GetString()!;

            IWireMessage msg = type switch
            {
                "MouseAbs" => new MouseAbsMessage(
                    v.GetProperty("x").GetUInt16(),
                    v.GetProperty("y").GetUInt16(),
                    (MouseButtonMask)v.GetProperty("buttonMask").GetUInt16(),
                    v.GetProperty("seq").GetUInt32()),
                "MouseRel" => new MouseRelMessage(
                    v.GetProperty("dx").GetInt16(),
                    v.GetProperty("dy").GetInt16(),
                    (MouseButtonMask)v.GetProperty("buttonMask").GetUInt16(),
                    v.GetProperty("seq").GetUInt32()),
                "MouseButton" => new MouseButtonMessage(
                    (RemoteMouseButton)v.GetProperty("button").GetByte(),
                    v.GetProperty("isDown").GetBoolean(),
                    v.GetProperty("clickCount").GetByte(),
                    v.GetProperty("hasNormalizedCoords").GetBoolean(),
                    v.GetProperty("x").GetUInt16(),
                    v.GetProperty("y").GetUInt16()),
                "MouseWheel" => new MouseWheelMessage(
                    v.GetProperty("dx").GetInt16(),
                    v.GetProperty("dy").GetInt16()),
                "KeyEvent" => new KeyEventMessage(
                    v.GetProperty("virtualKey").GetUInt16(),
                    v.GetProperty("scanCode").GetUInt16(),
                    v.GetProperty("isDown").GetBoolean(),
                    v.GetProperty("isExtended").GetBoolean(),
                    v.GetProperty("useScanCode").GetBoolean(),
                    (KeyModifiers)v.GetProperty("modifiers").GetUInt16()),
                "UnicodeText" => new UnicodeTextMessage(v.GetProperty("text").GetString()!),
                _ => throw new NotSupportedException(type)
            };

            byte[] encoded = WireCodec.Encode(msg);
            string actualHex = Convert.ToHexString(encoded).ToLowerInvariant();
            Assert.Equal(expectedHex, actualHex);

            var decoded = WireCodec.Decode(encoded);
            Assert.Equal(msg, decoded);
        }
    }

    [Fact]
    public void TelemetryAndUnicodeEmoji_RoundTrip()
    {
        var tele = new TelemetryMessage(2560, 1440, 60, 5, 11_500, 18, 240, true, false);
        Assert.Equal(tele, WireCodec.Decode(WireCodec.Encode(tele)));

        var emoji = new UnicodeTextMessage("Hello 🚀 नमस्ते");
        Assert.Equal(emoji, WireCodec.Decode(WireCodec.Encode(emoji)));
    }
}
