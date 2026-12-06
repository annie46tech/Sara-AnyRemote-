using System.Diagnostics;
using System.Runtime.InteropServices;
using AnyRemote.Core.Diagnostics;
using AnyRemote.Core.Protocol;

namespace AnyRemote.Input;

/// <summary>
/// Thread-safe Win32 SendInput injector with virtual-desktop multi-monitor coordinate mapping,
/// hardware scan code + Unicode text injection, and automatic Sticky-Key Safety Cleanup.
/// </summary>
public sealed class Win32InputInjector : IInputInjector
{
    private readonly Lock _gate = new();
    private readonly HashSet<ushort> _pressedVirtualKeys = [];
    private MouseButtonMask _pressedButtons = MouseButtonMask.None;
    private readonly bool _dryRun;
    private long _totalEventsInjected;
    private long _failedEventsCount;
    private int _lastErrorWin32;
    private long _lastErrorLogTick;
    private bool _disposed;

    public Win32InputInjector(bool dryRun = false)
    {
        _dryRun = dryRun;
    }

    public int ActivePressedKeyCount
    {
        get { lock (_gate) return _pressedVirtualKeys.Count; }
    }

    public MouseButtonMask ActiveMouseButtons
    {
        get { lock (_gate) return _pressedButtons; }
    }

    public long TotalEventsInjected => Interlocked.Read(ref _totalEventsInjected);
    public long FailedEventsCount => Interlocked.Read(ref _failedEventsCount);
    public int LastErrorWin32 => _lastErrorWin32;

    public void ProcessMessage(IWireMessage message)
    {
        ObjectDisposedException.ThrowIf(_disposed, this);

        switch (message)
        {
            case MouseAbsMessage abs:
                InjectMouseAbsolute(abs.X, abs.Y);
                break;
            case MouseRelMessage rel:
                InjectMouseRelative(rel.DeltaX, rel.DeltaY);
                break;
            case MouseButtonMessage btn:
                InjectMouseButton(btn);
                break;
            case MouseWheelMessage wheel:
                InjectMouseWheel(wheel.DeltaX, wheel.DeltaY);
                break;
            case KeyEventMessage key:
                InjectKeyEvent(key);
                break;
            case UnicodeTextMessage txt:
                InjectUnicodeText(txt.Text);
                break;
        }
    }

    public void ReleaseAllInputs()
    {
        lock (_gate)
        {
            var inputs = new List<INPUT>();

            if (_pressedButtons.HasFlag(MouseButtonMask.Left))
                inputs.Add(CreateMouseButtonInput(RemoteMouseButton.Left, isDown: false));
            if (_pressedButtons.HasFlag(MouseButtonMask.Right))
                inputs.Add(CreateMouseButtonInput(RemoteMouseButton.Right, isDown: false));
            if (_pressedButtons.HasFlag(MouseButtonMask.Middle))
                inputs.Add(CreateMouseButtonInput(RemoteMouseButton.Middle, isDown: false));
            if (_pressedButtons.HasFlag(MouseButtonMask.XButton1))
                inputs.Add(CreateMouseButtonInput(RemoteMouseButton.XButton1, isDown: false));
            if (_pressedButtons.HasFlag(MouseButtonMask.XButton2))
                inputs.Add(CreateMouseButtonInput(RemoteMouseButton.XButton2, isDown: false));
            _pressedButtons = MouseButtonMask.None;

            foreach (ushort vk in _pressedVirtualKeys)
            {
                inputs.Add(CreateKeyboardInput(vk, scanCode: 0, isDown: false, isExtended: IsExtendedVk(vk), useScanCode: false));
            }
            _pressedVirtualKeys.Clear();

            if (!_dryRun && inputs.Count > 0)
            {
                DispatchInputs([.. inputs]);
            }

            if (inputs.Count > 0)
            {
                DiagnosticsLogger.Info(DiagnosticsCategory.Input, $"Released {inputs.Count} held input(s) via Stuck-Key Safety Guard.");
            }
        }
    }

    private void InjectMouseAbsolute(ushort normX, ushort normY)
    {
        Interlocked.Increment(ref _totalEventsInjected);
        if (_dryRun) return;

        var input = new INPUT
        {
            type = InputTypeMouse,
            u = new InputUnion
            {
                mi = new MOUSEINPUT
                {
                    dx = normX,
                    dy = normY,
                    dwFlags = MouseEventfMove | MouseEventfAbsolute | MouseEventfVirtualDesk
                }
            }
        };
        DispatchInputs([input]);
    }

    private void InjectMouseRelative(short dx, short dy)
    {
        Interlocked.Increment(ref _totalEventsInjected);
        if (_dryRun) return;

        var input = new INPUT
        {
            type = InputTypeMouse,
            u = new InputUnion
            {
                mi = new MOUSEINPUT
                {
                    dx = dx,
                    dy = dy,
                    dwFlags = MouseEventfMove
                }
            }
        };
        DispatchInputs([input]);
    }

    private void InjectMouseButton(MouseButtonMessage msg)
    {
        lock (_gate)
        {
            MouseButtonMask flag = msg.Button switch
            {
                RemoteMouseButton.Left => MouseButtonMask.Left,
                RemoteMouseButton.Right => MouseButtonMask.Right,
                RemoteMouseButton.Middle => MouseButtonMask.Middle,
                RemoteMouseButton.XButton1 => MouseButtonMask.XButton1,
                RemoteMouseButton.XButton2 => MouseButtonMask.XButton2,
                _ => MouseButtonMask.None
            };

            if (msg.IsDown) _pressedButtons |= flag;
            else _pressedButtons &= ~flag;

            Interlocked.Increment(ref _totalEventsInjected);
            if (_dryRun) return;

            var list = new List<INPUT>(2);
            if (msg.HasNormalizedCoords)
            {
                list.Add(new INPUT
                {
                    type = InputTypeMouse,
                    u = new InputUnion
                    {
                        mi = new MOUSEINPUT
                        {
                            dx = msg.X,
                            dy = msg.Y,
                            dwFlags = MouseEventfMove | MouseEventfAbsolute | MouseEventfVirtualDesk
                        }
                    }
                });
            }

            list.Add(CreateMouseButtonInput(msg.Button, msg.IsDown));
            DispatchInputs([.. list]);
        }
    }

    private void InjectMouseWheel(short dx, short dy)
    {
        Interlocked.Increment(ref _totalEventsInjected);
        if (_dryRun) return;

        var list = new List<INPUT>(2);
        if (dy != 0)
        {
            list.Add(new INPUT
            {
                type = InputTypeMouse,
                u = new InputUnion
                {
                    mi = new MOUSEINPUT
                    {
                        mouseData = unchecked((uint)dy),
                        dwFlags = MouseEventfWheel
                    }
                }
            });
        }
        if (dx != 0)
        {
            list.Add(new INPUT
            {
                type = InputTypeMouse,
                u = new InputUnion
                {
                    mi = new MOUSEINPUT
                    {
                        mouseData = unchecked((uint)dx),
                        dwFlags = MouseEventfHWheel
                    }
                }
            });
        }
        if (list.Count > 0)
            DispatchInputs([.. list]);
    }

    private void InjectKeyEvent(KeyEventMessage msg)
    {
        lock (_gate)
        {
            if (msg.IsDown) _pressedVirtualKeys.Add(msg.VirtualKey);
            else _pressedVirtualKeys.Remove(msg.VirtualKey);

            Interlocked.Increment(ref _totalEventsInjected);
            if (_dryRun) return;

            ushort scan = msg.ScanCode != 0
                ? msg.ScanCode
                : (ushort)MapVirtualKeyW(msg.VirtualKey, MapVkToVsc);

            var input = CreateKeyboardInput(msg.VirtualKey, scan, msg.IsDown, msg.IsExtended, msg.UseScanCode && scan != 0);
            DispatchInputs([input]);
        }
    }

    private void InjectUnicodeText(string text)
    {
        if (string.IsNullOrEmpty(text)) return;
        Interlocked.Increment(ref _totalEventsInjected);
        if (_dryRun) return;

        var list = new List<INPUT>(text.Length * 2);
        foreach (char ch in text)
        {
            list.Add(new INPUT
            {
                type = InputTypeKeyboard,
                u = new InputUnion
                {
                    ki = new KEYBDINPUT
                    {
                        wVk = 0,
                        wScan = ch,
                        dwFlags = KeyEventfUnicode
                    }
                }
            });
            list.Add(new INPUT
            {
                type = InputTypeKeyboard,
                u = new InputUnion
                {
                    ki = new KEYBDINPUT
                    {
                        wVk = 0,
                        wScan = ch,
                        dwFlags = KeyEventfUnicode | KeyEventfKeyUp
                    }
                }
            });
        }

        DispatchInputs([.. list]);
    }

    private static INPUT CreateMouseButtonInput(RemoteMouseButton button, bool isDown)
    {
        uint flags = button switch
        {
            RemoteMouseButton.Left => isDown ? MouseEventfLeftDown : MouseEventfLeftUp,
            RemoteMouseButton.Right => isDown ? MouseEventfRightDown : MouseEventfRightUp,
            RemoteMouseButton.Middle => isDown ? MouseEventfMiddleDown : MouseEventfMiddleUp,
            RemoteMouseButton.XButton1 or RemoteMouseButton.XButton2 => isDown ? MouseEventfXDown : MouseEventfXUp,
            _ => 0
        };

        uint mouseData = button switch
        {
            RemoteMouseButton.XButton1 => 1,
            RemoteMouseButton.XButton2 => 2,
            _ => 0
        };

        return new INPUT
        {
            type = InputTypeMouse,
            u = new InputUnion
            {
                mi = new MOUSEINPUT { mouseData = mouseData, dwFlags = flags }
            }
        };
    }

    private static INPUT CreateKeyboardInput(ushort vk, ushort scanCode, bool isDown, bool isExtended, bool useScanCode)
    {
        uint flags = 0;
        if (!isDown) flags |= KeyEventfKeyUp;
        if (isExtended) flags |= KeyEventfExtendedKey;
        if (useScanCode) flags |= KeyEventfScanCode;

        return new INPUT
        {
            type = InputTypeKeyboard,
            u = new InputUnion
            {
                ki = new KEYBDINPUT
                {
                    wVk = useScanCode ? (ushort)0 : vk,
                    wScan = scanCode,
                    dwFlags = flags
                }
            }
        };
    }

    private static bool IsExtendedVk(ushort vk) => vk is
        0x21 or 0x22 or 0x23 or 0x24 or // PageUp, PageDown, End, Home
        0x25 or 0x26 or 0x27 or 0x28 or // Arrows
        0x2D or 0x2E or                 // Insert, Delete
        0x5B or 0x5C or                 // LWin, RWin
        0xA3 or 0xA5;                   // RCtrl, RAlt

    private void DispatchInputs(INPUT[] inputs)
    {
        if (inputs.Length == 0) return;
        uint sent = SendInput((uint)inputs.Length, inputs, Marshal.SizeOf<INPUT>());
        if (sent < inputs.Length)
        {
            int err = Marshal.GetLastWin32Error();
            _lastErrorWin32 = err;
            Interlocked.Increment(ref _failedEventsCount);

            long now = Stopwatch.GetTimestamp();
            if (now - _lastErrorLogTick > Stopwatch.Frequency * 2)
            {
                _lastErrorLogTick = now;
                string hint = err == 5 ? " (UIPI Access Denied: elevated/UAC window cannot be controlled from non-elevated host)" : string.Empty;
                DiagnosticsLogger.Warning(DiagnosticsCategory.Input, $"SendInput dispatched {sent}/{inputs.Length} events; Win32Error={err}{hint}");
            }
        }
    }

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        ReleaseAllInputs();
    }

    private const uint InputTypeMouse = 0;
    private const uint InputTypeKeyboard = 1;

    private const uint MouseEventfMove = 0x0001;
    private const uint MouseEventfLeftDown = 0x0002;
    private const uint MouseEventfLeftUp = 0x0004;
    private const uint MouseEventfRightDown = 0x0008;
    private const uint MouseEventfRightUp = 0x0010;
    private const uint MouseEventfMiddleDown = 0x0020;
    private const uint MouseEventfMiddleUp = 0x0040;
    private const uint MouseEventfXDown = 0x0080;
    private const uint MouseEventfXUp = 0x0100;
    private const uint MouseEventfWheel = 0x0800;
    private const uint MouseEventfHWheel = 0x1000;
    private const uint MouseEventfVirtualDesk = 0x4000;
    private const uint MouseEventfAbsolute = 0x8000;

    private const uint KeyEventfExtendedKey = 0x0001;
    private const uint KeyEventfKeyUp = 0x0002;
    private const uint KeyEventfUnicode = 0x0004;
    private const uint KeyEventfScanCode = 0x0008;
    private const uint MapVkToVsc = 0;

    [DllImport("user32.dll", SetLastError = true)]
    private static extern uint SendInput(uint nInputs, [In] INPUT[] pInputs, int cbSize);

    [DllImport("user32.dll")]
    private static extern uint MapVirtualKeyW(uint uCode, uint uMapType);

    [StructLayout(LayoutKind.Sequential)]
    private struct INPUT
    {
        public uint type;
        public InputUnion u;
    }

    [StructLayout(LayoutKind.Explicit)]
    private struct InputUnion
    {
        [FieldOffset(0)] public MOUSEINPUT mi;
        [FieldOffset(0)] public KEYBDINPUT ki;
        [FieldOffset(0)] public HARDWAREINPUT hi;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MOUSEINPUT
    {
        public int dx;
        public int dy;
        public uint mouseData;
        public uint dwFlags;
        public uint time;
        public nuint dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct KEYBDINPUT
    {
        public ushort wVk;
        public ushort wScan;
        public uint dwFlags;
        public uint time;
        public nuint dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct HARDWAREINPUT
    {
        public uint uMsg;
        public ushort wParamL;
        public ushort wParamH;
    }
}
