# Sara (AnyRemote) — Production Deployment Status Report

**Phase:** 10 — Authorized Infrastructure Provisioning & Controlled External Pilot  
**Cloud VPS Deployment Status:** **Blocked / Not Deployed (`No paid VPS approved or provisioned`)**  
**Static Marketing Website Status (`https://sara-anyremote-site.vercel.app`):** **LIVE (`Vercel Hobby`, `₹0/mo`, `HTTP 200` verified)**

---

## 1. Component Deployment Inventory

| Component | Target Environment | Phase 10 Deployment Status | Evidence / Reason |
| :--- | :--- | :--- | :--- |
| **`website/`** (9-route informational portal) | Vercel Edge CDN (`https://sara-anyremote-site.vercel.app`) | **LIVE (`HTTP 200`)** | Existing Vercel Hobby (`₹0/mo`) deployment verified online (`Len=1050`); local Vite production build & 7/7 tests re-verified clean; public downloads remain Coming Soon. |
| **`signaling-server/`** (`Docker + Caddy + SQLite`) | Cloud Linux VPS (`infra/docker-compose.yml`) | **Not Deployed Externally** *(Local build & 17/17 tests PASS)* | Blocked by Phase 10 zero-spend stop gate. Templates ([docker-compose.yml](file:///G:/Anydesk/infra/docker-compose.yml), [Caddyfile](file:///G:/Anydesk/infra/caddy/Caddyfile), [setup-ufw-firewall.sh](file:///G:/Anydesk/infra/scripts/setup-ufw-firewall.sh), [backup-sqlite.sh](file:///G:/Anydesk/infra/scripts/backup-sqlite.sh), [restore-sqlite.sh](file:///G:/Anydesk/infra/scripts/restore-sqlite.sh)) remain staged locally without live secrets. |
| **`coturn/`** (`turnserver.conf` relay) | Cloud Linux VPS (`network_mode: host`) | **Not Deployed Externally** | Blocked by Phase 10 zero-spend stop gate (cannot expose UDP `3478` / `49152–49652` without a dedicated VPS). |
| **`browser-client/`** (Sara Web Console) | Vercel SPA / Local Vite Preview | **Not Exposed Publicly** *(Local build & 4 Playwright E2E suites PASS)* | Held off external DNS until an HTTPS/WSS cloud signaling domain is approved and deployed. |
| **`host-windows/` & `mobile-client/`** (`0.2.0-rc.1`) | Private Beta Installers | **Not Published** | Preserved offline; commercial Authenticode signing (`₹0` spent) and physical Android testing (`0` phones attached) not yet executed. |

---

## 2. Deployment Commands Not Executed (Staged Only)

Zero provisioning commands (`ufw --force enable`, `docker compose up -d`, `certbot`, DNS mutations) were executed against any remote server or cloud account. All local verification ran safely against loopback `127.0.0.1` ephemeral instances and temporary directories cleaned up automatically.
