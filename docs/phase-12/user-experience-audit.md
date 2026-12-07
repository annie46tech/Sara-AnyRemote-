# Sara (AnyRemote) — Phase 12 User Experience & Terminology Audit

**Phase:** 12 — Local Pilot Execution & Release Candidate Stabilization  
**Inspected Surfaces:** Windows Tray Host (`AnyRemote.TrayApp`), Browser Console (`browser-client/`), Android Client (`mobile-client/`)

---

## 1. Workflow & UX Review Summary

| UX Surface | Inspected Files | Findings & Status |
| :--- | :--- | :--- |
| **First-Time Setup & Windows Tray UI** | [MainWindow.xaml](file:///G:/Anydesk/host-windows/src/AnyRemote.TrayApp/Views/MainWindow.xaml), [MainViewModel.cs](file:///G:/Anydesk/host-windows/src/AnyRemote.TrayApp/ViewModels/MainViewModel.cs) | Clean card hierarchy (`THIS PC ID` copy action, hardware encoder summary, dynamic `LAN <ip>` signaling status, paired device revocation, Emergency Disconnect button, Dark/Light toggle). Term `"AnyRemote Host"` retained consistently as technical binary/host identity alongside Sara portal branding. |
| **Browser Registration, Login & Dashboard** | [LoginPage.tsx](file:///G:/Anydesk/browser-client/src/pages/LoginPage.tsx), [DashboardPage.tsx](file:///G:/Anydesk/browser-client/src/pages/DashboardPage.tsx) | Clear invite-code field, explicit memory-only JWT notice, collapsible environment selector (`Local Dev` allows loopback + private LAN cleanly; `Cloud Staging`/`Production` enforces HTTPS/WSS), device status chips, and explicit `Revoke` action. |
| **QR / SAS Pairing & Approval** | [PairingPage.tsx](file:///G:/Anydesk/browser-client/src/pages/PairingPage.tsx), `ApprovalDialog.xaml` | Step-by-step Ed25519 URI validation (`Ed25519 Verified` feedback), human-readable 6-digit SAS verification, and host-side consent prompt. |
| **Remote Session HUD & Diagnostics** | [RemoteSessionPage.tsx](file:///G:/Anydesk/browser-client/src/pages/RemoteSessionPage.tsx), [remoteSessionManager.ts](file:///G:/Anydesk/browser-client/src/rtc/remoteSessionManager.ts) | Fixed Phase 11 CSS `capitalize` typography leak on ICE labels so HUD accurately shows `<Quality> • Direct LAN (host)` / `P2P STUN (srflx)` / `TURN Relay (relay)`. Added `3.5s` host-approval hint, `20s` timeout recovery button (`Retry Connection`), and explicit `"TURN relay required but unavailable"` error copy. |
| **Settings & Privacy Indicators** | [SettingsPage.tsx](file:///G:/Anydesk/browser-client/src/pages/SettingsPage.tsx), [home_screen.dart](file:///G:/Anydesk/mobile-client/lib/features/home/home_screen.dart) | Clear `Rotate Browser Keypair`, `Trusted Pairings` revoke buttons, memory-only token disclosure, and mobile mDNS refresh / dark theme toggles. Zero broken navigation or conflicting security claims found. |
