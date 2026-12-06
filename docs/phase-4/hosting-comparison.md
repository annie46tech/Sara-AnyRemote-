# Sara (AnyRemote) — Cloud Hosting Evaluation & Recommendation

**Scope:** Hosting comparison for persistent WebSocket `signaling-server/` and UDP/TLS `coturn` relay infrastructure. Website (`website/`) is already deployed separately on Vercel Hobby (`$0/mo`).

---

## 1. Platform Comparison for `signaling-server/`

| Criterion | Fly.io | Railway | Render | Dedicated VPS (Hetzner / DigitalOcean / Linode) |
| --- | --- | --- | --- | --- |
| **Persistent WebSockets** | Native (`auto_stop_machines="off"`, long-lived TCP/WS) | Native persistent container | Native on paid instances (Starter spins continuously; Free tier sleeps!) | Native bare-VM / Docker Compose |
| **Deployment Complexity** | Low (`fly.toml` + `Dockerfile` prepared) | Very Low (`Dockerfile` + managed volume) | Low (`render.yaml` prepared) | Medium (Nginx/Caddy TLS + firewall + systemd/Docker) |
| **Monthly Cost (Typical Starter)** | ~$5–$10/mo (`shared-cpu-1x` + `1 GB` volume) | ~$5/mo base usage + volume | $7/mo (`starter` web service) + disk add-on (~$0.25/GB) | ~$4–$6/mo (`1–2 vCPU`, `2 GB RAM`, `20–40 GB NVMe`) |
| **Geographic Latency** | Multi-region edge (`sin`, `bom`, `iad`, `fra`) | Single region per service (US/EU/SG) | Single region per service | Single region per VM (or manual multi-VM) |
| **Persistent Storage (`/data`)** | Attached NVMe Volume (`1 GB+`) | Persistent Volume | Persistent Disk (paid plans only) | Local SSD + easy `sqlite3 .backup` cron |
| **TLS (`wss://` / HTTPS)** | Automatic edge TLS | Automatic edge TLS | Automatic edge TLS | Let's Encrypt via Caddy / Certbot |
| **Co-locating `coturn` (UDP 3478)** | Complex (requires dedicated IPv4 / raw UDP setup) | Not designed for raw UDP TURN relays | HTTP/TCP only — **cannot host UDP `coturn`** | **Full support** for `coturn` UDP `3478` + `49152-49652` + `turns:5349` |
| **Monitoring & Logs** | Built-in metrics + log drain | Built-in logs & metrics | Built-in logs & metrics | `docker compose logs` + `/api/v1/metrics` |

---

## 2. Recommendation & Budget Estimate

- **Recommended Combined Cost-Optimal Architecture (Beta Launch):**
  - **Option A (Managed PaaS + Dedicated Coturn VM — Easiest Ops):**
    - `website/` -> **Vercel Hobby** (`$0/mo`, deployed)
    - `signaling-server/` -> **Fly.io** (`fly.toml` prepared, ~$5–$8/mo with 1 GB volume + automatic global TLS)
    - `coturn/` -> Small **Hetzner / DigitalOcean Droplet** (~$4–$6/mo with generous bandwidth for UDP + TLS 5349 relay)
    - **Estimated Total:** **~$10–$14/month**
  - **Option B (Single VPS Docker Stack — Lowest Cost & Full UDP Control):**
    - `website/` -> **Vercel Hobby** (`$0/mo`)
    - `signaling-server/` + `coturn` -> Single `infra/docker-compose.yml` VM (~$4.50–$6/mo) behind Caddy HTTPS/WSS reverse proxy.
    - **Estimated Total:** **~$5–$6/month**

*Per Phase 4 instructions, **zero paid hosting services have been purchased** pending your explicit budget approval.*
