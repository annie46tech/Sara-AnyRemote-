# Sara (AnyRemote) — Real WAN & TURN Connectivity Test Results

**Phase:** 10 — Authorized Infrastructure Provisioning & Controlled External Pilot  
**External WAN / Carrier NAT / Coturn Test Status:** **BLOCKED (`Not Tested` — Zero external VPS / Coturn node provisioned)**

---

## 1. Honest Execution Record

Because the operator declined paid cloud VPS infrastructure (`"i dont want to spend money on it"`), **no external TURN server or public WSS signaling node exists on the internet**. Consequently:

| Phase 9 Plan ID | Scenario | External WAN Result | Observed ICE Path / Metrics |
| :--- | :--- | :--- | :--- |
| **WAN-01** | Home Fiber Wi-Fi ↔ Same LAN / Hairpin | **Blocked / Not Tested externally** | Localhost/LAN direct verified locally (`1728x1080`, `~59 fps`, `1 ms`, `LanDirect`) — does NOT replace multi-network Wi-Fi NAT validation. |
| **WAN-02** | Windows Host (Wi-Fi) ↔ Browser (Mobile Network Hotspot) | **Blocked / Not Tested** | Requires external WSS signaling & STUN/TURN VPS (`N/A` without VPS). |
| **WAN-03** | Windows Host (Hotspot) ↔ Browser (Wi-Fi) & Cross-ISP | **Blocked / Not Tested** | Requires external WSS signaling (`N/A`). |
| **WAN-04** | Forced Coturn Relay / Symmetric NAT (`turns:5349`) | **Blocked / Not Tested** | Requires deployed Coturn UDP/TLS relay on static public IPv4 (`N/A`). *(Note: server-side HMAC-SHA1 credential minting & 60s expiry remain unit-tested in `signaling.test.ts`.)* |
| **WAN-05** | Network Interruption / Wi-Fi ↔ 4G/5G ICE Restart Handoff | **Blocked / Not Tested** | Requires external cross-carrier device testing (`N/A`). |
| **WAN-06** | Live Coturn Credential Refresh Over Long Session | **Blocked / Not Tested** | Unit-tested in `IceConfigProvider` only (`PASS`); live Coturn allocation untested. |

---

## 2. Unverified Claims Explicitly Excluded

Sara (AnyRemote) **does NOT claim**:
- Successful cross-ISP internet remote desktop streaming;
- Successful mobile `4G/5G` CGNAT traversal through Coturn;
- Verified frame rate, jitter, or relay throughput over public WAN links.

These capabilities remain strictly **unverified until an external signaling + Coturn node is deployed**.
