# Sara (AnyRemote) — Local Network Connectivity & DHCP Resilience Report

**Phase:** 11 — Zero-Cost Deployment & Connectivity Optimization  
**Network Interfaces Observed on Test Workstation:** `Wi-Fi: 192.168.1.35 (Dhcp)`, `Tailscale: 100.89.155.0 (Manual)`

---

## 1. Local Network Bugs Discovered & Fixed in Phase 11

Real end-to-end testing against the workstation's active DHCP Wi-Fi IP (`192.168.1.35`) surfaced two silent blockers preventing zero-cost multi-device LAN signaling without paid domains/certificates:

1. **Windows Host Blocked RFC1918 `ws://` LAN Signaling (`HostSettings.cs`):**
   - **Root Cause:** `HostSettings.ResolveEffectiveSignalingUrl()` allowed plaintext `ws://` in `LocalDev` mode *only* when `uri.IsLoopback` (`127.0.0.1` / `localhost`), throwing `InvalidOperationException` on `ws://192.168.1.35:<port>/ws`.
   - **Fix Applied:** Added `IsLoopbackOrPrivateLanHost()` inside [HostSettings.cs](file:///G:/Anydesk/host-windows/src/AnyRemote.Core/Config/HostSettings.cs) permitting `ws://` in `LocalDev` for `localhost`, loopback, RFC1918 (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local (`169.254.0.0/16`), and private overlay/CGNAT ranges (`100.64.0.0/10`), **while keeping plaintext `ws://` strictly blocked for public hosts in `LocalDev`, `CloudStaging`, and `Production`** (verified by `SignalingServerCompatTests.cs`).
2. **Browser Console CSP & LAN Origin Policy Blocked Local LAN Fetch/WS (`index.html` & `env.ts`):**
   - **Root Cause:** [browser-client/index.html](file:///G:/Anydesk/browser-client/index.html) CSP `connect-src` allowed only `http://127.0.0.1:* http://localhost:*`, causing Chromium to refuse `fetch("http://192.168.1.35:...")` before leaving the browser.
   - **Fix Applied:** Updated local Vite `index.html` `connect-src` cleanly (`'self' https: wss: http: ws:`) while keeping Vercel cloud edge CSP (`browser-client/vercel.json`) locked to `'self' https: wss:` AND tightening `validateEndpointConfig()` in [env.ts](file:///G:/Anydesk/browser-client/src/config/env.ts) (`isPrivateOrLoopbackHost()`) so plaintext public domains fail pre-flight validation.
3. **Dynamic DHCP & Multi-Adapter LAN Discovery (`MdnsAdvertiser.cs` & `MainViewModel.cs`):**
   - Added `MdnsAdvertiser.GetLocalIpv4Addresses()` and hooked `NetworkChange.NetworkAddressChanged` inside [MdnsAdvertiser.cs](file:///G:/Anydesk/host-windows/src/AnyRemote.Network/Discovery/MdnsAdvertiser.cs) and [MainViewModel.cs](file:///G:/Anydesk/host-windows/src/AnyRemote.TrayApp/ViewModels/MainViewModel.cs) so Ethernet ↔ Wi-Fi transitions and DHCP IP renewals immediately re-broadcast mDNS announcements and refresh `SignalingStatusText` (`LAN 192.168.1.35`) without hardcoding private IPs.

---

## 2. Executed Local Network Verification Matrix

| Scenario | Execution Method | Observed Outcome |
| :--- | :--- | :--- |
| **Loopback Host ↔ Chrome (`127.0.0.1`)** | `real_windows_browser_e2e.mjs` + `browser_e2e.mjs` | **PASS** — `1728x1080`, `1 ms` RTT, `blur` + clean disconnect `ActiveKeys=0 ActiveButtons=None`, zero errors. |
| **Detected DHCP Wi-Fi IPv4 (`192.168.1.35`) Host ↔ Browser** | `lan_connectivity_test.mjs` | **PASS** — `ws://192.168.1.35:<port>/ws`, `hostOnlineOverLanIp: true`, `Direct LAN (host)` badge rendered in HUD, `1728x1080`, `ActiveKeys=0 ActiveButtons=None`, zero console/page errors. |
| **Local Signaling Server Restart & Auto-Reconnect** | `reliability_drill.mjs` | **PASS** — Windows Host auto-reconnected & authenticated cleanly without process restart. |
| **Multi-NIC Enumeration (`MdnsAdvertiser`)** | `DiagnosticsAndSettingsTests.MdnsAdvertiser_DiscoversValidNonLoopbackIpv4Addresses` | **PASS** — Returns valid non-loopback IPv4s prioritizing physical gateway NICs ahead of virtual/overlay links. |
| **Separate Physical Client Machine on Same Wi-Fi / Cross-Subnet / Physical Android** | Separate hardware availability | **Not Tested** (no secondary phone/laptop attached; protocol parity & Wi-Fi adapter path verified locally via `192.168.1.35`). |
