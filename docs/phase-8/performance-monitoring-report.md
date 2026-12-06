# Sara (AnyRemote) — Phase 8 Performance & Multi-Session Memory Report (`0.2.0-rc.1`)

**Harness:** [perf_and_stability_e2e.mjs](file:///g:/Anydesk/browser-client/e2e/perf_and_stability_e2e.mjs)  
**Test Environment:** Real Windows 11 Host (`AnyRemote.LiveVerify.exe` WGC + D3D11 + Hardware H.264 + SIPSorcery WebRTC + `--dry-run` `Win32InputInjector`) ↔ Real Invite-Only `signaling-server/` ↔ Chromium `browser-client/`.

---

## 1. Windows Host Working-Set Investigation & Fix Verification

In Phase 7 (`217.31 MB` after 5 cycles), `WorkingSet64` climbed every reconnect (`45.28 -> 150.94 -> 164.95 -> 174.08 -> 189.70 -> 217.31 MB`). Code inspection identified repeated transient COM `ImmediateContext` wrapper creation inside `D3D11VideoConverter.cs` and deferred Gen2 collection of native-backed DXGI/SIPSorcery session buffers across rapid teardowns.

- **Fixes Applied (`host-windows/`):**
  1. Cached `ID3D11DeviceContext _immediateContext` once in `D3D11VideoConverter` and explicitly disposed it alongside `_videoContext` and `_videoDevice`.
  2. Triggered `GC.Collect(2, GCCollectionMode.Optimized, blocking: false)` inside `RemoteDesktopSession.DisposeAsync()` after closing capture, encoder, converter, and WebRTC handles.

### Phase 7 vs Phase 8 Working-Set Memory Comparison (`1080p@60` Over 5 Cycles)

| Measurement Point | Phase 7 Baseline (`MB`) | Phase 8 Fixed (`MB`) | Delta |
| --- | --- | --- | --- |
| Baseline (Idle) | `45.28 MB` | `45.16 MB` | `-0.12 MB` |
| After Cycle 1 | `150.94 MB` | `121.82 MB` | **`-29.12 MB`** |
| After Cycle 2 | `164.95 MB` | `158.34 MB` | **`-6.61 MB`** |
| After Cycle 3 | `174.08 MB` | `146.14 MB` (reclaimed) | **`-27.94 MB`** |
| After Cycle 4 | `189.70 MB` | `166.69 MB` | **`-23.01 MB`** |
| **After Cycle 5 (Post-Teardown)** | **`217.31 MB` (rising)** | **`145.34 MB` (bounded plateau)** | **`-71.97 MB (-33.1%)`** |

---

## 2. Phase 8 Measured Benchmark Results

### A. `1080p@60` Profile (5 Consecutive Cycles)
- **Cold Connect / First Frame (Cycle 1):** `4,131 ms` (`1728x1080`, `60 FPS`, `1 ms` RTT, `8000 kbps`)
- **Warm Reconnect Time (Cycles 2–5):** **`412–529 ms`** (`1728x1080`, `57–58 FPS`, `1 ms` RTT, `8000 kbps`)
- **Disconnect & `ReleaseAllInputs()` Latency:** `45–58 ms` (`5/5` binary inputs per cycle, `ActiveKeys=0 ActiveButtons=None` across all 5 cycles)
- **Total Host CPU Time (5 full cycles):** `8,187.5 ms` cumulative across the run (`359.4 ms` idle baseline)

### B. `720p@30` Scaled Profile (2 Consecutive Cycles)
- **Cold Connect / First Frame (Cycle 1):** `3,917 ms` (`1152x720`, `27 FPS`, `1 ms` RTT, `956 kbps`, `148.15 MB`)
- **Cycle 2 Reconnect:** `522 ms` (`1152x720`, `29 FPS`, `1 ms` RTT, `4480 kbps`, `126.08 MB` — down `-22.1 MB` after Cycle 1 peak!)
- **Host Telemetry Range:** `16–30 FPS`, `4480–8000 kbps`, `0` browser console/page errors.

*Note:* Loopback RTT (`1 ms`) reflects real local service execution; WAN/TURN relay latency awaits an approved live Coturn VPS.
