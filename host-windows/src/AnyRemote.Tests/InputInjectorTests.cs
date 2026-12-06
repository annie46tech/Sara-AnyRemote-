using AnyRemote.Core.Protocol;
using AnyRemote.Input;
using Xunit;

namespace AnyRemote.Tests;

public sealed class InputInjectorTests
{
    [Fact]
    public void StickyKeyGuard_ReleasesAllHeldKeysAndButtonsOnDisconnect()
    {
        using var injector = new Win32InputInjector(dryRun: true);

        injector.ProcessMessage(new KeyEventMessage(0x11, 29, IsDown: true, IsExtended: false, UseScanCode: true, KeyModifiers.Ctrl));
        injector.ProcessMessage(new KeyEventMessage(0x10, 42, IsDown: true, IsExtended: false, UseScanCode: true, KeyModifiers.Ctrl | KeyModifiers.Shift));
        injector.ProcessMessage(new MouseButtonMessage(RemoteMouseButton.Left, IsDown: true));
        injector.ProcessMessage(new MouseButtonMessage(RemoteMouseButton.Right, IsDown: true));

        Assert.Equal(2, injector.ActivePressedKeyCount);
        Assert.True(injector.ActiveMouseButtons.HasFlag(MouseButtonMask.Left));
        Assert.True(injector.ActiveMouseButtons.HasFlag(MouseButtonMask.Right));

        injector.ReleaseAllInputs();

        Assert.Equal(0, injector.ActivePressedKeyCount);
        Assert.Equal(MouseButtonMask.None, injector.ActiveMouseButtons);
    }
}
