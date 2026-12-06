# AnyRemote — Known Limitations & Release Conditions

**As of Phase 2.5 Audit (`0.2.0-beta.1`) — 2026-12-07**

## 1. Platform & Feature Scope Limitations

1. **Local Wi-Fi / LAN Only (No WAN / Internet Relay Yet):**
   - Current discovery (`MdnsAdvertiser`) and WebSocket signaling (`LanSignalingServer`) require both devices on the same private Wi-Fi/LAN subnet without AP client isolation.
   - Public signaling (`signaling-server/`), WAN ICE traversal, and managed `coturn` STUN/TURN relays belong to Phases 3 & 4 and are intentionally **not deployed**.
2. **No Browser Remote Client or iOS Release Yet:**
   - Android (`0.2.0-beta.1+2`) and Windows Host (`0.2.0-beta.1`) exist and run. iOS TestFlight and Web Browser remote control are planned in future roadmap phases.
3. **Physical Android Field Verification Pending:**
   - Automated tests (`9/9`) and Android Emulator (`Medium_Phone_API_36.1`) install/launch (`1728×1080`, `22 FPS`, `2.0 Mbps`, `2 ms RTT` recorded in Milestone 2 LAN test) succeeded, but **no physical Android handset was connected during Phase 2.5**, so real-device Wi-Fi throughput, battery/thermal behavior, and physical touchscreen latency remain unmeasured.

## 2. Installer & Distribution Limitations

1. **Windows Installer is Unsigned (`NotSigned`):**
   - `AnyRemote-Host-Setup-0.2.0-beta.1.exe` is built self-contained and verified locally, but lacks a commercial Authenticode signature. Windows SmartScreen will warn users if executed without signing. Consequently, Downloads shows **Coming Soon** rather than publishing unsigned `.exe` binaries to the public.
2. **Windows Uninstaller File-Lock Race on Immediate Force-Kill:**
   - When `AnyRemote.TrayApp.exe` was killed via `Stop-Process -Force` and `unins000.exe` ran within 1 second (`task-1246`), top-level `.dll`/`.exe` binaries remained temporarily locked and stayed in the install folder. Waiting 4 seconds after exit (`task-1283`) yielded completely clean removal (`RemainingDir=False`, shortcuts and Run key deleted).
3. **Official Website Forms Operate in Development Mode:**
   - Beta registration (`/beta`) and Contact (`/contact`) validate fields locally in browser state because the Phase 4 backend API (`VITE_API_BASE_URL`) is not live yet.
4. **Website Test Runner DevDependency Advisories:**
   - `npm audit --omit=dev` shows 0 production vulnerabilities, while dev-only `vitest@3.2.7` pulls `@vitest/mocker` and `tinypool` with 3 known advisories (fixable later when upgrading to Vitest 5).
