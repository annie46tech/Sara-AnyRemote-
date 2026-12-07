# Sara (AnyRemote) — Zero-Cost Hosting & Deployment Research

**Phase:** 11 — Zero-Cost Deployment & Connectivity Optimization  
**Authorized Budget:** **₹0 (`$0.00`)** — Zero accounts created, zero paid infrastructure provisioned, zero trials/credits counted as permanent free hosting.

---

## 1. Free-Tier & Zero-Cost Option Evaluation Matrix

| Hosting / Tunnel Option | Cost | Idle / Cold-Start Behavior | Bandwidth / Concurrency Limits | WebSocket Support? | Raw UDP / Coturn Support? | Persistent SQLite Disk? | Security & Privacy Assessment | Suitable For |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Vercel Hobby** (`website/` & `browser-client/` SPAs) | **₹0** (`$0`) | Global CDN edge (no VM sleep) | `100 GB`/mo bandwidth (fair use / non-commercial hobby terms) | No long-lived Node WS server | **No UDP / No Coturn** | **No** (stateless static + serverless limits) | Edge TLS 1.3 + CSP/HSTS headers verified (`https://sara-anyremote-site.vercel.app`) | **Production Static Frontend / Docs / Portal** |
| **Self-Hosted Signaling on Existing PC** (`signaling-server` on Windows LAN IP) | **₹0** (`$0`) | Always awake while host PC runs; auto-reconnect in `SignalingClient.cs` | Limited only by LAN Wi-Fi/Ethernet link (`~1 Gbps+`) | **Yes** (`ws://` on LAN, optional local TLS) | **N/A on same LAN** (peers connect directly via `host` UDP candidates) | **Yes** (local NVMe SQLite WAL + `backup-sqlite.sh`) | Highest privacy (`zero cloud metadata leakage`); **must NOT be exposed raw to public internet without TLS (`https/wss`) & UFW** | **Local / Home / Office LAN Pilot** |
| **Zero-Cost Mesh Overlay (`Tailscale` Personal Free / WireGuard)** *(detected interface on local machine)* | **₹0** (Personal plan) | No cold-start sleep | Direct P2P WireGuard or Tailscale DERP fallback | **Yes** over private `100.x.y.z` overlay | **Yes** (peers already inside WireGuard mesh see `100.x` IPv4 directly) | Runs on operator PC | E2E encrypted WireGuard overlay without opening router ports; **requires Tailscale client installed on both endpoints** | **Trusted Personal Multi-Network Access (Zero-Cost Remote)** |
| **Cloudflare Quick Tunnels (`trycloudflare.com`)** | **₹0** (No account required) | URL rotates cleanly on every restart | Capped at **`200` concurrent in-flight requests** (`429` above cap); SSE unsupported | **Yes** (HTTP upgrade -> WSS cleanly) | **No public UDP / No STUN / No Coturn** | Runs on local PC | Exposes local signaling port via Cloudflare HTTPS/WSS (`Origin` + JWT + Ed25519 still enforced); URL changes per session | **Short-Term Developer Remote Signaling Tests Only** |
| **Render Free Web Service** | **₹0** | **Spins down after `15 min` idle**; **`30–50 s` cold start** | `750` free instance hours/month; shared small CPU/RAM | Partial (drops on sleep/idle) | **No** (HTTP proxy only; zero UDP `3478`/`49152–49652`) | **No** (ephemeral filesystem; free DBs expire after `30d`) | Public endpoint; cannot persist SQLite signaling state cleanly without paid disk | **Unsuitable for Sara** (loses SQLite state & sleeps) |
| **Oracle Cloud Always Free (Ampere A1 / AMD Micro)** | **₹0** ongoing *(card check)* | **Does NOT sleep on idle** | Up to **`1,500` OCPU-hr + `9,000` GB-hr/mo** (~`2` OCPUs / `12 GB` ARM or `2×` AMD Micro) + **`10 TB` egress** | **Yes** | **Yes** (real Linux VM + public IPv4 + security list UDP ports if card-verified) | **Yes** (up to `200 GB` block storage) | Full Linux VM (`Docker + Caddy + Coturn`); **requires credit/debit card verification & suffers home-region "out of capacity" limits**; zero accounts created under strict ₹0 rule | **Future External Pilot (if card-verified free tenancy later approved)** |

---

## 2. Recommended Zero-Cost Architecture (`₹0` Total Spend)

1. **Primary Verified Setup (Local Network Pilot):**
   - Run `signaling-server` on the operator's Windows/Linux host bound cleanly to LAN/loopback (`SARA_REGISTRATION_MODE=invite_only`, SQLite WAL persistence).
   - Host `website/` (and optionally `browser-client/`) cleanly on **Vercel Hobby (`₹0`)** or local Vite preview (`127.0.0.1` for WebCrypto secure origin).
   - Connect peers directly via `Direct LAN (host)` ICE candidates over Wi-Fi / Ethernet (`~1 ms` RTT, zero third-party media relays).
2. **Optional Cross-Subnet / Out-of-LAN Free Remote Path (Without Public Exposure):**
   - Use **Tailscale Personal Free (`₹0`)** private WireGuard mesh between the user's own devices (note: `MdnsAdvertiser.GetLocalIpv4Addresses()` already detects primary LAN adapters first and secondary/overlay interfaces like Tailscale safely), OR use **Cloudflare Quick Tunnels (`trycloudflare.com`) + `stun:stun.l.google.com:19302` (`stun_only`)** temporarily for non-symmetric NAT WebRTC tests.
   - **Explicit Constraint:** Public `trycloudflare.com` and Render/Vercel **do NOT provide UDP TURN relay (`turn:`/`turns:`)**, so strict symmetric CGNAT / UDP-blocked networks will display Sara's clear diagnostic: *"TURN relay required but unavailable"*.
