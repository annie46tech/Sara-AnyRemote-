# Sara (AnyRemote) — Phase 10 Infrastructure Provisioning & Zero-Spend Gate Report

**Phase:** 10 — Authorized Infrastructure Provisioning & Controlled External Pilot  
**Provisioning Status:** **STOPPED / NOT PROVISIONED (User Declined Paid Infrastructure: `"i dont want to spend money on it"`)**  
**Actual Cloud / Domain / Certificate Expenditure:** **₹0 (`$0.00`)**

---

## 1. Approval Gate Presentation & User Spending Decision

Before creating any cloud account, renting a VPS, buying a domain, or exposing public signaling/TURN endpoints, Phase 10 evaluated the Phase 9 infrastructure budget options:

| Option | Provider & Region | Monthly Est. (INR pre-GST) | Monthly Est. (INR incl. ~18% GST) | Transfer & Resources | Provisioning Decision |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Paid Option A (Previously Recommended)** | **Vercel Hobby** (`website` + `browser-client`) + **DigitalOcean `blr1` (Bengaluru)** 1 GB + Custom Domain | `~₹560` VPS + `~₹75/mo` amortized domain | **~₹735 / mo** | 1 vCPU, 1 GB RAM, 25 GB SSD, 1 TB transfer; sub-25 ms India RTT | **NOT APPROVED (`Declined paid spend`)** |
| **Paid Option B** | **Vercel Hobby** + **Hetzner CX23** Singapore / EU + Custom Domain | `~₹560 – ₹940` VPS + `~₹75/mo` domain | **~₹735 – ₹1,185 / mo** | 2 vCPU, 4 GB RAM, 40 GB NVMe, up to 20 TB (EU) | **NOT APPROVED (`Declined paid spend`)** |
| **Zero-Spend Option C (Active Local Pilot Only)** | **Vercel Hobby** (`website/` public showcase, ₹0) + **Local Host/LAN Signaling (`127.0.0.1` / LAN IP)** | **₹0** | **₹0** | Same-LAN / VPN local execution; **no public VPS, no paid TURN relay** | **ACTIVE (`₹0` spend enforced)** |

---

## 2. Why Free-Tier Public Alternatives Cannot Replace a VPS for External WAN + Coturn

Evaluating strictly zero-cost paths without spending money:
1. **Free HTTP PaaS (Render Free, Vercel Serverless, Cloudflare Workers):** Terminate HTTP/WebSockets only and **cannot open raw UDP port ranges (`3478`, `49152–49652/udp`)** needed by Coturn for symmetric carrier NAT WebRTC relay fallback. Free tiers also sleep/spin down idle instances, dropping active signaling connections.
2. **Self-Hosted Operator Home PC + Router Port Forwarding + Free DDNS (e.g., DuckDNS):** Costs `₹0` only if the operator's ISP assigns a **non-CGNAT public IPv4** and router UPnP/forwarding is manually opened for `:443`, `:3478/udp+tcp`, `:5349/tcp`, and `49152–49652/udp`. However, **this exposes the operator's residential IP address**, fails under common Indian residential ISP CGNAT, and has **not** been deployed or tested here.
3. **Cloud Free Trials / Always-Free VMs requiring Credit/Debit Card Verification:** Not created because creating cloud accounts and exposing public billing/endpoints requires explicit operator approval and billing identity.

---

## 3. Security Implications & Rollback Posture (Zero Spend)

- **Zero External Attack Surface Created:** Because no public IP, DNS `A` record, or Coturn relay port was opened on the internet, zero third parties can reach Sara's development signaling server.
- **Instant Reversibility / Rollback:** No cloud teardown needed; local repository remains safely versioned in `infra/` templates ready for future deployment only if infrastructure budget is explicitly approved later.
