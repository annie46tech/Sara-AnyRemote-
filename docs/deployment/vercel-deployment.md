# Sara (AnyRemote) — Official Website Vercel Deployment Guide

**Website Package:** `website/` (`React + TypeScript + Vite`)  
**Scope:** Phase 3.6 Deployment Preparation — **Not deployed yet; no domain purchased.**

---

## 1. Hosting Separation Rule

- **Vercel** hosts **only** the static `website/` Vite single-page application (`dist/`).
- **Do NOT deploy `signaling-server/` to Vercel.** Persistent WebSockets require long-lived stateful Node.js sockets and SQLite/PostgreSQL connectivity; host `signaling-server/` separately on Fly.io, Railway, Render, or a container VPS (see `docs/phase-3/deployment-architecture.md`).

---

## 2. Vercel Project Configuration

When connecting the repository in Vercel (when future public launch is approved):

- **Root Directory:** `website`
- **Framework Preset:** `Vite`
- **Install Command:** `npm ci`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Node.js Version:** `22.x`

### Configured File (`website/vercel.json`)
`website/vercel.json` defines:
1. **SPA Route Fallback Rewrite:** All client routes (`/features`, `/downloads`, `/how-it-works`, `/docs`, `/security`, `/about`, `/contact`, `/beta`) rewrite cleanly to `/index.html`.
2. **Security Headers:** `Content-Security-Policy` (matching `index.html` & `public/_headers`), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`.
3. **Asset Caching:** Immutable long-lived cache header on hashed `/assets/*` bundles.

---

## 3. Environment Variables & Secrets Hygiene

Only non-sensitive `VITE_*` variables are permitted inside Vercel Project Settings because Vite inlines `VITE_*` variables into public JavaScript bundles:

| Variable | Preview / Phase 3 Default | Production (Future Phase 4+) |
| --- | --- | --- |
| `VITE_API_BASE_URL` | *Unset / empty* (runs forms cleanly in Development Mode) | `https://api.<custom-domain>` |
| `VITE_WINDOWS_DOWNLOAD_URL` | *Unset / empty* (shows honest Coming Soon state) | Verified Authenticode-signed installer HTTPS URL |
| `VITE_ANDROID_DOWNLOAD_URL` | *Unset / empty* (shows honest Coming Soon state) | Verified signed & physical-tested APK HTTPS URL |

**Never** place `SARA_JWT_SECRET`, database URLs, TURN secrets, keystore passwords, or private keys in Vercel environment variables.

---

## 4. Preview vs. Production Deployments & Custom Domains

1. **Preview Deployments:** Every non-`main` PR/feature branch builds an isolated `*.vercel.app` preview with `VITE_API_BASE_URL` empty (no development backend credentials exposed).
2. **Production Deployments:** Triggered strictly from `main` after release sign-off.
3. **Custom Domain Setup (When Purchased Later):**
   - Add apex domain (`<domain>`) and `www.<domain>` under **Project Settings → Domains**.
   - Configure DNS `A` / `CNAME` (`cname.vercel-dns.com`) records at your registrar.
   - Vercel automatically provisions TLS/SSL certificates once DNS propagates.
   - Update `connect-src` in `website/index.html`, `website/vercel.json`, and `website/public/_headers` before enabling `VITE_API_BASE_URL` so CSP permits the production API domain.
