using System.Buffers.Binary;
using System.Text;

namespace AnyRemote.Core.Protocol;

/// <summary>
/// Canonical Little-Endian binary encoder/decoder matching shared/protocol/wire-format.md.
/// </summary>
public static class WireCodec
{
    public const byte ProtocolVersion = 0x01;
    public const int MaxUnicodeBytes = 4096;
    public const int MaxControlJsonBytes = 32768;

    public static byte[] Encode(IWireMessage message)
    {
        switch (message)
        {
            case MouseAbsMessage m:
            {
                var buf = new byte[12];
                WriteHeader(buf, WireMessageType.MouseAbs, (ushort)m.ButtonMask);
                BinaryPrimitives.WriteUInt16LittleEndian(buf.AsSpan(4, 2), m.X);
                BinaryPrimitives.WriteUInt16LittleEndian(buf.AsSpan(6, 2), m.Y);
                BinaryPrimitives.WriteUInt32LittleEndian(buf.AsSpan(8, 4), m.Sequence);
                return buf;
            }
            case MouseRelMessage m:
            {
                var buf = new byte[12];
                WriteHeader(buf, WireMessageType.MouseRel, (ushort)m.ButtonMask);
                BinaryPrimitives.WriteInt16LittleEndian(buf.AsSpan(4, 2), m.DeltaX);
                BinaryPrimitives.WriteInt16LittleEndian(buf.AsSpan(6, 2), m.DeltaY);
                BinaryPrimitives.WriteUInt32LittleEndian(buf.AsSpan(8, 4), m.Sequence);
                return buf;
            }
            case MouseButtonMessage m:
            {
                ushort flags = (ushort)((m.IsDown ? 1 : 0) | (m.HasNormalizedCoords ? 2 : 0));
                var buf = new byte[10];
                WriteHeader(buf, WireMessageType.MouseButton, flags);
                buf[4] = (byte)m.Button;
                buf[5] = m.ClickCount;
                BinaryPrimitives.WriteUInt16LittleEndian(buf.AsSpan(6, 2), m.X);
                BinaryPrimitives.WriteUInt16LittleEndian(buf.AsSpan(8, 2), m.Y);
                return buf;
            }
            case MouseWheelMessage m:
            {
                var buf = new byte[8];
                WriteHeader(buf, WireMessageType.MouseWheel, 0);
                BinaryPrimitives.WriteInt16LittleEndian(buf.AsSpan(4, 2), m.DeltaX);
                BinaryPrimitives.WriteInt16LittleEndian(buf.AsSpan(6, 2), m.DeltaY);
                return buf;
            }
            case KeyEventMessage m:
            {
                ushort flags = (ushort)((m.IsDown ? 1 : 0) | (m.IsExtended ? 2 : 0) | (m.UseScanCode ? 4 : 0));
                var buf = new byte[10];
                WriteHeader(buf, WireMessageType.KeyEvent, flags);
                BinaryPrimitives.WriteUInt16LittleEndian(buf.AsSpan(4, 2), m.VirtualKey);
                BinaryPrimitives.WriteUInt16LittleEndian(buf.AsSpan(6, 2), m.ScanCode);
                BinaryPrimitives.WriteUInt16LittleEndian(buf.AsSpan(8, 2), (ushort)m.Modifiers);
                return buf;
            }
            case UnicodeTextMessage m:
            {
                int byteLen = Encoding.UTF8.GetByteCount(m.Text);
                if (byteLen > MaxUnicodeBytes)
                    throw new ArgumentOutOfRangeException(nameof(message), $"Unicode text exceeds {MaxUnicodeBytes} bytes.");

                var buf = new byte[6 + byteLen];
                WriteHeader(buf, WireMessageType.UnicodeText, 0);
                BinaryPrimitives.WriteUInt16LittleEndian(buf.AsSpan(4, 2), (ushort)byteLen);
                Encoding.UTF8.GetBytes(m.Text, buf.AsSpan(6));
                return buf;
            }
            case ControlJsonMessage m:
            {
                int byteLen = Encoding.UTF8.GetByteCount(m.Json);
                if (byteLen > MaxControlJsonBytes)
                    throw new ArgumentOutOfRangeException(nameof(message), $"Control JSON exceeds {MaxControlJsonBytes} bytes.");

                var buf = new byte[6 + byteLen];
                WriteHeader(buf, WireMessageType.ControlJson, 0);
                BinaryPrimitives.WriteUInt16LittleEndian(buf.AsSpan(4, 2), (ushort)byteLen);
                Encoding.UTF8.GetBytes(m.Json, buf.AsSpan(6));
                return buf;
            }
            case TelemetryMessage m:
            {
                ushort flags = (ushort)((m.IsHardwareEncoded ? 1 : 0) | (m.IsHevc ? 2 : 0));
                var buf = new byte[16];
                WriteHeader(buf, WireMessageType.Telemetry, flags);
                BinaryPrimitives.WriteUInt16LittleEndian(buf.AsSpan(4, 2), m.Width);
                BinaryPrimitives.WriteUInt16LittleEndian(buf.AsSpan(6, 2), m.Height);
                buf[8] = m.Fps;
                buf[9] = m.LossPercentX10;
                BinaryPrimitives.WriteUInt16LittleEndian(buf.AsSpan(10, 2), m.BitrateKbps);
                BinaryPrimitives.WriteUInt16LittleEndian(buf.AsSpan(12, 2), m.RttMs);
                BinaryPrimitives.WriteUInt16LittleEndian(buf.AsSpan(14, 2), m.EncodeTimeUs10);
                return buf;
            }
            default:
                throw new NotSupportedException($"Unsupported wire message type: {message.GetType().Name}");
        }
    }

    public static IWireMessage Decode(ReadOnlySpan<byte> data)
    {
        if (data.Length < 4)
            throw new InvalidDataException("Wire packet shorter than 4-byte header.");

        if (data[0] != ProtocolVersion)
            throw new InvalidDataException($"Unsupported wire protocol version 0x{data[0]:X2}.");

        var msgType = (WireMessageType)data[1];
        ushort flags = BinaryPrimitives.ReadUInt16LittleEndian(data.Slice(2, 2));

        switch (msgType)
        {
            case WireMessageType.MouseAbs:
            {
                EnsureLength(data, 12, msgType);
                return new MouseAbsMessage(
                    BinaryPrimitives.ReadUInt16LittleEndian(data.Slice(4, 2)),
                    BinaryPrimitives.ReadUInt16LittleEndian(data.Slice(6, 2)),
                    (MouseButtonMask)flags,
                    BinaryPrimitives.ReadUInt32LittleEndian(data.Slice(8, 4)));
            }
            case WireMessageType.MouseRel:
            {
                EnsureLength(data, 12, msgType);
                return new MouseRelMessage(
                    BinaryPrimitives.ReadInt16LittleEndian(data.Slice(4, 2)),
                    BinaryPrimitives.ReadInt16LittleEndian(data.Slice(6, 2)),
                    (MouseButtonMask)flags,
                    BinaryPrimitives.ReadUInt32LittleEndian(data.Slice(8, 4)));
            }
            case WireMessageType.MouseButton:
            {
                EnsureLength(data, 10, msgType);
                return new MouseButtonMessage(
                    (RemoteMouseButton)data[4],
                    IsDown: (flags & 1) != 0,
                    ClickCount: data[5],
                    HasNormalizedCoords: (flags & 2) != 0,
                    X: BinaryPrimitives.ReadUInt16LittleEndian(data.Slice(6, 2)),
                    Y: BinaryPrimitives.ReadUInt16LittleEndian(data.Slice(8, 2)));
            }
            case WireMessageType.MouseWheel:
            {
                EnsureLength(data, 8, msgType);
                return new MouseWheelMessage(
                    BinaryPrimitives.ReadInt16LittleEndian(data.Slice(4, 2)),
                    BinaryPrimitives.ReadInt16LittleEndian(data.Slice(6, 2)));
            }
            case WireMessageType.KeyEvent:
            {
                EnsureLength(data, 10, msgType);
                return new KeyEventMessage(
                    BinaryPrimitives.ReadUInt16LittleEndian(data.Slice(4, 2)),
                    BinaryPrimitives.ReadUInt16LittleEndian(data.Slice(6, 2)),
                    IsDown: (flags & 1) != 0,
                    IsExtended: (flags & 2) != 0,
                    UseScanCode: (flags & 4) != 0,
                    Modifiers: (KeyModifiers)BinaryPrimitives.ReadUInt16LittleEndian(data.Slice(8, 2)));
            }
            case WireMessageType.UnicodeText:
            {
                EnsureLength(data, 6, msgType);
                ushort len = BinaryPrimitives.ReadUInt16LittleEndian(data.Slice(4, 2));
                if (len > MaxUnicodeBytes || data.Length != 6 + len)
                    throw new InvalidDataException("Invalid UnicodeText payload length.");
                return new UnicodeTextMessage(Encoding.UTF8.GetString(data.Slice(6, len)));
            }
            case WireMessageType.ControlJson:
            {
                EnsureLength(data, 6, msgType);
                ushort len = BinaryPrimitives.ReadUInt16LittleEndian(data.Slice(4, 2));
                if (len > MaxControlJsonBytes || data.Length != 6 + len)
                    throw new InvalidDataException("Invalid ControlJson payload length.");
                return new ControlJsonMessage(Encoding.UTF8.GetString(data.Slice(6, len)));
            }
            case WireMessageType.Telemetry:
            {
                EnsureLength(data, 16, msgType);
                return new TelemetryMessage(
                    Width: BinaryPrimitives.ReadUInt16LittleEndian(data.Slice(4, 2)),
                    Height: BinaryPrimitives.ReadUInt16LittleEndian(data.Slice(6, 2)),
                    Fps: data[8],
                    LossPercentX10: data[9],
                    BitrateKbps: BinaryPrimitives.ReadUInt16LittleEndian(data.Slice(10, 2)),
                    RttMs: BinaryPrimitives.ReadUInt16LittleEndian(data.Slice(12, 2)),
                    EncodeTimeUs10: BinaryPrimitives.ReadUInt16LittleEndian(data.Slice(14, 2)),
                    IsHardwareEncoded: (flags & 1) != 0,
                    IsHevc: (flags & 2) != 0);
            }
            default:
                throw new InvalidDataException($"Unknown wire message type 0x{(byte)msgType:X2}.");
        }
    }

    private static void WriteHeader(Span<byte> buf, WireMessageType type, ushort flags)
    {
        buf[0] = ProtocolVersion;
        buf[1] = (byte)type;
        BinaryPrimitives.WriteUInt16LittleEndian(buf.Slice(2, 2), flags);
    }

    private static void EnsureLength(ReadOnlySpan<byte> data, int expectedMin, WireMessageType type)
    {
        if (data.Length < expectedMin)
            throw new InvalidDataException($"Packet {type} too short: {data.Length} < {expectedMin}.");
    }
}
