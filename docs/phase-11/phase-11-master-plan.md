# Sara (AnyRemote) — Phase 11 Master Plan: Zero-Cost Deployment & Connectivity Optimization

**Branch:** `feature/phase-11-zero-cost-optimization` (from Phase 10 commit `b12bc8c`)  
**Budget Cap Enforced:** **`₹0 / $0.00`** — Zero paid VPS, domains, subscriptions, hardware, or commercial certificates.  
**Release Candidate Policy:** Preserves `0.2.0-beta.1` and `0.2.0-rc.1` binaries untouched while building verified `0.2.0-rc.2` release packages for Phase 9–11 code improvements (without publishing or distributing publicly).

---

## 1. Phase 11 Objectives & Completion Summary

| Workstream | Core Improvement / Deliverable | Status |
| :--- | :--- | :--- |
| **1. Audit & Branch** | Audited git history, Phase 1–10 docs, `adb devices -l` (`0` attached), adapters (`Wi-Fi 192.168.1.35`, `Tailscale 100.89.155.0`), branched `feature/phase-11-zero-cost-optimization`. | **Complete** |
| **2. Zero-Cost Hosting Research** | Documented Vercel Hobby (`₹0`), Self-Hosted LAN/Desktop Signaling, Tailscale Free Mesh, Cloudflare Quick Tunnels (`200` concurrent limit, zero UDP), Render Free (`15m` sleep, zero UDP, ephemeral disk), and Oracle Always Free (`card check`). | **Complete** |
| **3. Local Network Connectivity** | Fixed `HostSettings.ResolveEffectiveSignalingUrl()` blocking RFC1918 `ws://` LAN IPs in `LocalDev`; added `MdnsAdvertiser.GetLocalIpv4Addresses()` + `NetworkAddressChanged` dynamic re-broadcast; added real LAN IP E2E (`lan_connectivity_test.mjs`). | **Complete (`PASS` on `192.168.1.35`)** |
| **4. Zero-Cost Signaling Architecture** | Preserved `invite_only`, Ed25519 challenge-response, HPKE SDP/ICE sealing, rate limits, revocations, and secret redaction across loopback & LAN modes. | **Complete** |
| **5. WebRTC & NAT Diagnostics** | Added `resolveIcePathFromStats()` (`Direct LAN (host)` / `P2P STUN (srflx)` / `TURN Relay (relay)`), `3.5s` approval hint, `20s` answer timeout, and explicit *"TURN relay required but unavailable"* classification in Browser & Android. | **Complete (`PASS`)** |
| **6. Android & Windows Audits** | Audited `AndroidManifest.xml`, lifecycle, wakelock cleanup, DHCP/UI status in `MainViewModel.cs`, emergency disconnect, and `ReleaseAllInputs()`. Physical Android remains **Pending** (`0` ADB phones). | **Complete** |
| **7–12. Security Audit, RC.2 Build, Tests & Docs** | Ran `npm audit --omit=dev` (`0` vulns), secret scan (`0` hits), all unit/E2E/Playwright suites, built `0.2.0-rc.2` Windows/Android packages (offline preserved), wrote 12 Phase 11 docs, committed locally. | **Complete** |
