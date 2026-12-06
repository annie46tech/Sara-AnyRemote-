# AnyRemote Website — Deployment & Security Guide

## 1. Architecture & Static Build
The `website/` app is a standalone Vite + React + TypeScript single-page application designed to deploy cleanly to **Cloudflare Pages** (recommended), Netlify, or any static HTTPS CDN host.

### Build Commands
- Install dependencies: `npm ci`
- Run typecheck & tests: `npm run typecheck && npm test`
- Build production bundle: `npm run build` (outputs to `dist/`)

## 2. Environment Variables
Only non-sensitive public configuration variables prefixed with `VITE_` are supported (see `.env.example`):
- `VITE_API_BASE_URL`: Leave empty in Phase 2 (runs forms in transparent **Development Mode**). Set to the future `https://api.<domain>` Fastify backend once Phase 4 is deployed.
- `VITE_WINDOWS_DOWNLOAD_URL` / `VITE_ANDROID_DOWNLOAD_URL`: Leave empty until signed production installers are hosted on HTTPS with verified SHA-256 checksums.

## 3. Security Headers (`public/_headers`)
`public/_headers` configures strict security headers for Cloudflare Pages / compatible edge hosts:
- `Content-Security-Policy`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`
- `Strict-Transport-Security`: `max-age=31536000; includeSubDomains; preload`
- `X-Content-Type-Options`: `nosniff`
- `X-Frame-Options`: `DENY`
- `Referrer-Policy`: `strict-origin-when-cross-origin`
- `Permissions-Policy`: `camera=(), microphone=(), geolocation=()`

## 4. SPA Routing (`public/_redirects`)
`public/_redirects` rewrites unknown paths to `/index.html` with `200` so client-side routes (`/features`, `/downloads`, `/docs`, `/beta`, etc.) resolve cleanly on direct navigation.
