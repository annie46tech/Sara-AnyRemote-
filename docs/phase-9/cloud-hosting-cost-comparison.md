# Sara (AnyRemote) — Cloud Hosting Cost & Infrastructure Comparison (INR & USD)

**Phase:** 9 — External Pilot Enablement & Production Infrastructure  
**Release Candidate Baseline:** `0.2.0-rc.1`  
**Status:** Budget & Architecture Comparison Only (**No paid resources provisioned or purchased**)

---

## 1. Architectural Requirements for External Pilot

Sara has two distinct hosting workloads:

1. **Static Web Frontends (`website/` & `browser-client/`):**
   - Already compatible with **Vercel Hobby / Pro** global edge CDN (`https://sara-anyremote-site.vercel.app` is live at `$0/month` on Hobby).
   - Serves React SPA bundles and security headers (`CSP`, `HSTS`, `X-Frame-Options`). No state or TURN media passes through Vercel.
2. **Stateful Control Plane & NAT Traversal (`signaling-server` + `coturn` + TLS Reverse Proxy):**
   - Requires a **Linux VM / VPS with a static public IPv4**, unrestricted **UDP (`3478`, `49152–49652`) + TCP/TLS (`443`, `3478`, `5349`)**, and **persistent NVMe/SSD volume** for `sara-signaling.sqlite` WAL database and automated snapshots.
   - **Why PaaS containers (Render Web Services / Vercel Functions / standard Fly HTTP apps) fail for Coturn:** Free or HTTP-only PaaS layers terminate HTTP(S) only and cannot expose raw UDP port ranges (`49152–49652/udp`) with stable public IPv4 bindings required for symmetric NAT WebRTC relay fallback.

---

## 2. Cloud Hosting Comparison Matrix (USD & Approximate INR)

> **Exchange & Tax Basis:** Reference conversion at **~₹93–₹95 / USD** before applicable Indian **18% GST** (digital services / cloud billing) and card FX markup (2–5% on non-INR billing cards). Exact monthly charges vary by INR FX rate and bandwidth overage.

| Provider & Plan | Region Options Relevant to Pilot | Compute / Storage / Bandwidth | Coturn UDP + Caddy TLS Ready? | Est. Monthly Cost (USD) | Est. Monthly Cost (INR, pre-GST) | Est. Monthly Cost (INR, incl. ~18% GST) | Suitability Assessment |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Vercel Hobby** (`website` + `browser-client`) | Global Anycast Edge | Static SPAs, TLS 1.3, 100 GB bandwidth | Static only (no Node WS or Coturn) | `$0.00` | **₹0** | **₹0** | **Keep for frontend CDN** (already live for `website/`). |
| **Hetzner Cloud CX23** | EU (`Falkenstein`/`Helsinki`), **Singapore** (+20–40% tiering; **no Mumbai DC**) | 2 vCPU, 4 GB RAM, 40 GB NVMe, **20 TB** traffic (EU) / lower SG quota | **Yes** (Full Linux root + UFW + Docker + Host networking) | `~$5.99 – $7.00` (EU) / `~$8–$10` (SG) | **~₹560 – ₹940** | **~₹660 – ₹1,110** | **Best overall performance-to-cost** if Singapore/EU latency (`~55–140 ms` from India) is acceptable; generous 20 TB EU egress. |
| **DigitalOcean Basic Droplet (1 GB)** | **Bengaluru (`blr1`)**, Singapore (`sgp1`) | 1 vCPU, 1 GB RAM, 25 GB SSD, **1 TB** transfer | **Yes** (Full root + UFW + Docker + Coturn) | `$6.00` | **~₹560** | **~₹660** | **Lowest-cost Indian DC entry** (`blr1` sub-25 ms ping in India). Swap file (`1 GB`) recommended for Node + Coturn + Caddy. |
| **DigitalOcean Basic Droplet (4 GB)** | **Bengaluru (`blr1`)**, Singapore (`sgp1`) | 2 vCPU, 4 GB RAM, 80 GB SSD, **4 TB** transfer | **Yes** | `$24.00` | **~₹2,250** | **~₹2,650** | High headroom for simultaneous 1080p60 TURN relay sessions during scaling. |
| **AWS Lightsail (1 GB / Mumbai)** | **Mumbai (`ap-south-1`)**, Singapore | 1 vCPU, 1 GB RAM, 40 GB SSD (**note: Mumbai halves bundled transfer** vs US/EU) | **Yes** (requires manual Lightsail firewall UDP `49152–49652` rules) | `$7.00` | **~₹655** | **~₹775** | Viable Indian DC option (`ap-south-1`), though Mumbai bandwidth allowance is tighter (`500 GB–1 TB` on small tiers) and egress overage charges apply. |
| **Fly.io** (Containers, Signaling Only) | Mumbai (`bom`), Singapore (`sin`) | 1 shared CPU + 256–512 MB RAM + 1 GB Volume | **Signaling only** (Coturn UDP relay range unreliable/unsupported on standard Anycast proxy) | `~$5 – $10` | **~₹470 – ₹940** | **~₹555 – ₹1,110** | Good only if paired with external TURN provider or separate Coturn VM; splits architecture unnecessarily. |
| **Render Starter** | Singapore / Oregon | 0.5 CPU, 512 MB RAM + Persistent Disk (`$0.25/GB`) | **No** (no arbitrary UDP port range for Coturn) | `~$7.25+` | **~₹680+** | **~₹800+** | Insufficient for unified signaling + Coturn node. |

---

## 3. Bandwidth & TURN Cost Considerations

Most Sara remote sessions establish **direct peer-to-peer DTLS-SRTP** (`lan_direct` or `p2p_stun`), consuming **0 GB** of VPS relay bandwidth (signaling envelopes average `< 15 KB` per session handshake).  
However, restrictive CGNAT cellular carriers (`4G`/`5G`) or corporate firewalls fallback to **Coturn relay (`turn_udp` / `turn_tls`)**:
- At `2.5 Mbps` H.264 1080p stream rate: `~1.1 GB/hour` relayed per active TURN-relayed user.
- `100` relayed pilot hours/month = `~110 GB` VPS egress (well inside a `1 TB` Bengaluru Droplet or `20 TB` Hetzner EU allowance).
- Coturn template `max-bps=3145728` (~3 Mbps/session cap) and `total-quota=200` prevent runaway relay egress bills from abusive callers.

---

## 4. Recommended Stack & Monthly Budget Summary (Pending Approval)

| Tier | Architecture | Monthly Cost (INR incl. ~18% GST estimate) | Recommended When |
| :--- | :--- | :--- | :--- |
| **Option A (Recommended for Indian External Pilot)** | **Vercel Hobby** (`website` + `browser-client`) + **DigitalOcean `blr1` 1 GB/1 vCPU (`$6/mo`)** running Caddy TLS + `sara-signaling` + `coturn` + Custom Domain (`~₹900/yr` amortised `~₹75/mo`) | **~₹735 / month** | External pilot testers are predominantly in India (`< 30 ms` signaling/TURN RTT, predictable single-VM backup & firewall). |
| **Option B (Recommended if Global / Heavy TURN Egress)** | **Vercel Hobby** + **Hetzner CX23 Singapore/EU (`$6–$10/mo`)** + Custom Domain (`~₹75/mo`) | **~₹735 – ₹1,185 / month** | Expecting international testers or high relay throughput needing 4 GB RAM + high NVMe/traffic caps. |

> **Cost-Control Gate:** Zero servers, domains, or certificates have been ordered. No recurring spend occurs until the operator explicitly approves Option A or Option B.
