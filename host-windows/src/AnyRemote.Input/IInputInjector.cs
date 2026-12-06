using AnyRemote.Core.Protocol;

namespace AnyRemote.Input;

public interface IInputInjector : IDisposable
{
    void ProcessMessage(IWireMessage message);
    void ReleaseAllInputs();
    int ActivePressedKeyCount { get; }
    MouseButtonMask ActiveMouseButtons { get; }
    long TotalEventsInjected { get; }
    long FailedEventsCount { get; }
    int LastErrorWin32 { get; }
}
