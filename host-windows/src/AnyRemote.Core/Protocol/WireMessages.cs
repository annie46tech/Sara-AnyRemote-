namespace AnyRemote.Core.Protocol;

public enum WireMessageType : byte
{
    MouseAbs = 0x01,
    MouseRel = 0x02,
    MouseButton = 0x03,
    MouseWheel = 0x04,
    KeyEvent = 0x05,
    UnicodeText = 0x06,
    ControlJson = 0x07,
    Telemetry = 0x08
}

public enum RemoteMouseButton : byte
{
    Left = 1,
    Right = 2,
    Middle = 3,
    XButton1 = 4,
    XButton2 = 5
}

[Flags]
public enum MouseButtonMask : ushort
{
    None = 0,
    Left = 1 << 0,
    Right = 1 << 1,
    Middle = 1 << 2,
    XButton1 = 1 << 3,
    XButton2 = 1 << 4
}

[Flags]
public enum KeyModifiers : ushort
{
    None = 0,
    Ctrl = 1 << 0,
    Alt = 1 << 1,
    Shift = 1 << 2,
    Win = 1 << 3
}

public interface IWireMessage
{
    WireMessageType MessageType { get; }
}

public sealed record MouseAbsMessage(
    ushort X,
    ushort Y,
    MouseButtonMask ButtonMask,
    uint Sequence) : IWireMessage
{
    public WireMessageType MessageType => WireMessageType.MouseAbs;
}

public sealed record MouseRelMessage(
    short DeltaX,
    short DeltaY,
    MouseButtonMask ButtonMask,
    uint Sequence) : IWireMessage
{
    public WireMessageType MessageType => WireMessageType.MouseRel;
}

public sealed record MouseButtonMessage(
    RemoteMouseButton Button,
    bool IsDown,
    byte ClickCount = 1,
    bool HasNormalizedCoords = false,
    ushort X = 0,
    ushort Y = 0) : IWireMessage
{
    public WireMessageType MessageType => WireMessageType.MouseButton;
}

public sealed record MouseWheelMessage(
    short DeltaX,
    short DeltaY) : IWireMessage
{
    public WireMessageType MessageType => WireMessageType.MouseWheel;
}

public sealed record KeyEventMessage(
    ushort VirtualKey,
    ushort ScanCode,
    bool IsDown,
    bool IsExtended,
    bool UseScanCode,
    KeyModifiers Modifiers) : IWireMessage
{
    public WireMessageType MessageType => WireMessageType.KeyEvent;
}

public sealed record UnicodeTextMessage(string Text) : IWireMessage
{
    public WireMessageType MessageType => WireMessageType.UnicodeText;
}

public sealed record ControlJsonMessage(string Json) : IWireMessage
{
    public WireMessageType MessageType => WireMessageType.ControlJson;
}

public sealed record TelemetryMessage(
    ushort Width,
    ushort Height,
    byte Fps,
    byte LossPercentX10,
    ushort BitrateKbps,
    ushort RttMs,
    ushort EncodeTimeUs10,
    bool IsHardwareEncoded,
    bool IsHevc) : IWireMessage
{
    public WireMessageType MessageType => WireMessageType.Telemetry;
}
