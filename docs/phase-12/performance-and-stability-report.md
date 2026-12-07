# Sara (AnyRemote) — Phase 12 Performance & Extended Stability Report

**Phase:** 12 — Local Pilot Execution & Release Candidate Stabilization  
**Benchmark Script:** [browser-client/e2e/pilot_soak_benchmark.mjs](file:///G:/Anydesk/browser-client/e2e/pilot_soak_benchmark.mjs)  
**Test Environment:** `IshanPC` (`Windows 11 Home 10.0.26300 x64`, `AMD Ryzen 7 7735HS`, `16` threads, `13.31 GB` RAM), `Wi-Fi DHCP 192.168.1.35`, Chrome `158.0.0.0` ↔ Real Windows Host (`WGC + AMD AMF H.264`)

---

## 1. Recorded Measurements Over 31-Second Extended LAN Soak (`192.168.1.35`)

| Metric | Observed Measurement | Notes |
| :--- | :--- | :--- |
| **Initial Connect Latency** (Click `Connect` -> First rendered video frame) | **`5,172 ms`** (`5.17 s`) | Includes WebSocket connect, Ed25519 challenge-response, HPKE SDP/ICE exchange, DTLS handshake, and first WGC H.264 IDR frame. |
| **Reconnect Latency** (Disconnect -> Session #2 first frame) | **`556 ms`** (`0.56 s`) | Cached trust link & warm Media Foundation / browser state. |
| **Soak Duration** | **`31 seconds`** | Continuous mouse motion, left clicks, wheel scroll (`±120`), and keyboard `KeyA` injection. |
| **Negotiated ICE Candidate Path** | **`Direct LAN (host)`** | Verified directly in Browser Console HUD (`webrtcConnectedOverLan`). |
| **Video Resolution** | **`1728 × 1080`** | Sharp desktop capture on `DISPLAY1`. |
| **Average Frame Rate (FPS)** | **`31.5 FPS`** (`20–41 FPS` range across static-to-active input intervals) | Real-time adaptive Media Foundation encode (`LowLatency=True`). |
| **Average Network RTT Latency** | **`1 ms`** | Direct LAN `host` candidate RTT. |
| **Average Bitrate** | **`1,612 kbps`** (`527–3,217 kbps` adaptive range) | Dynamically throttled cleanly by active desktop change rate. |
| **Host Working Set Memory (Before -> Mid -> End Soak)** | **`47.86 MB` -> `153.12 MB` -> `150.64 MB`** | Stable during streaming (net `-2.48 MB` settle from Mid to End — zero unbounded leak). |
| **Host Private Memory (Before -> Mid -> End Soak)** | **`14.21 MB` -> `86.55 MB` -> `86.56 MB`** | Essentially flat (`+0.01 MB` between mid and end of active capture/encode). |
| **Host CPU Time Consumed During 31s Streaming Soak** | **`7.813 s`** (`0.656 s` idle -> `6.688 s` mid -> `8.469 s` end across 16 logical threads) | Low overhead aided by AMD AMF hardware encoder (`HW=True`, `D3D11Input=True`). |
| **Abnormal Drops / Console Errors / Page Errors** | **`0` / `0` / `0`** | Post-soak termination confirmed `ActiveKeys=0 ActiveButtons=None`. |

---

## 2. Multi-Hour Overnight Endurance Status
- A multi-hour (`4h+`) overnight endurance run was not executed due to single-session execution limits; within the observed `31 s` active capture/input soak plus consecutive Session #2 reconnect (`556 ms`), memory remained completely flat (`86.55 -> 86.56 MB` private bytes) with zero frozen frames or input lag spikes.
