# Sara (AnyRemote) Website — Phase 2 Visual Quality & Performance Audit

**Branch:** `feature/website-3d`  
**Audit Scope:** Full 9-route desktop (`1440×900`) and mobile (`390×844`) visual pass, Three.js bundle optimization, accessibility/keyboard navigation, manifest failure handling, console/network audit, and WebGL context-loss recovery.  
**Policy Compliance:** ₹0 spend maintained; zero changes to `host-windows/`, `mobile-client/`, or `signaling-server/`; no deployments, remote pushes, or binary publications.

---

## 1. Before / After Performance & Bundle Measurements

Production build (`tsc -b && vite build`) measurements comparing commit `cce0f15` (before) against Phase 2 optimization (after removing `@react-three/drei`, adding pure Three.js `<RoundedPanel>`, and isolating `@react-three/fiber` into its own vendor chunk):

| Metric | Before Phase 2 Audit | After Phase 2 Optimization | Delta |
| :--- | :--- | :--- | :--- |
| **Installed Dependency Packages (`website`)** | `356` packages | `303` packages | **`-53` packages** |
| **Vite Transformed Modules** | `2,639` modules | `2,076` modules | **`-563` modules** |
| **Production Build Time** | `10.21 s` | `7.79 s` | **`-2.42 s` (`23.7%` faster)** |
| **Main App Entry JS (`index-*.js`)** | `218.57 kB` (`69.79 kB` gzip) | `221.59 kB` (`70.77 kB` gzip) | `+0.98 kB` gzip (spatial labels + skip link) |
| **Three.js Vendor (`vendor-three-*.js`, lazy)** | `823.43 kB` (`222.10 kB` gzip, combined w/ R3F+Drei) | **`683.19 kB` (`175.97 kB` gzip)** | **`-140.24 kB` (`-46.13 kB` gzip)** |
| **R3F Vendor (`vendor-r3f-*.js`, lazy)** | Bundled inside `vendor-three` | **`135.20 kB` (`44.21 kB` gzip)** | Decoupled for independent caching |
| **Non-WebGL Browser 3D JS Payload** | `0 B` (lazy-gated) | `0 B` (lazy-gated) | Unchanged (`vendor-three` / `vendor-r3f` never loaded) |

> **Bundle Note:** `vendor-three` (`683.19 kB` / `175.97 kB` gzip) reflects the core `three@0.169` library imported as a namespace by `@react-three/fiber`'s reconciler (`import * as THREE from 'three'`). Further size reduction below Vite's default `500 kB` warning threshold would require dropping React Three Fiber or writing raw WebGL2 shaders directly; keeping `three` + `r3f` lazy-loaded strictly behind `useWebGLSupport()` already ensures zero blocking cost on initial HTML paint and zero download on non-WebGL browsers.

---

## 2. Visual Findings & Fixes Applied

Baseline screenshots inspected across all 9 routes (`audit_before_desk_*.png`, `audit_before_mob_*.png`, `audit_before_light_features.png`):

| Finding | Location | Fix Implemented | Result |
| :--- | :--- | :--- | :--- |
| **Channel tabs wrapped onto two rows at desktop `1440×900`** | [DownloadCenterSection.tsx](file:///G:/Anydesk/website/src/components/DownloadCenterSection.tsx) | Constrained heading to `lg:max-w-xl` and added `shrink-0 whitespace-nowrap` on the channel tab bar (`RELEASE CANDIDATE`, `BETA ARCHIVE`, `STABLE`). | Single-row horizontal tab bar confirmed in `audit_after_desk_downloads.png` & `audit_after_desk_home.png`. |
| **3D Connectivity topology nodes lacked spatial labels inside canvas** | [ConnectivityExplorer.tsx](file:///G:/Anydesk/website/src/components/ConnectivityExplorer.tsx) | Added non-interactive glass HUD callout labels mapped to `Windows Host`, `Signaling Server (WSS)`, `STUN`, `TURN Relay (Fallback)`, `Android Client`, and `Browser Client` reflecting active mode. | Diagram immediately readable without cross-referencing cards below (`audit_after_desk_home.png`). |
| **No keyboard Skip-to-Main-Content landmark link** | [Layout.tsx](file:///G:/Anydesk/website/src/components/Layout.tsx) | Added accessible `sr-only focus:not-sr-only` anchor targeting `<main id="main-content" tabIndex={-1}>`. | Confirmed first `Tab` stop focuses `"Skip to main content"` cleanly in Playwright. |
| **Mobile 3D hero slightly tight at `390px` viewport width** | [HeroDevicesScene.tsx](file:///G:/Anydesk/website/src/components/three/HeroDevicesScene.tsx) | Tightened compact viewport rig scale (`0.76 -> 0.68`) and replaced `@react-three/drei`'s `RoundedBox` with pure-Three `<RoundedPanel>` ([RoundedPanel.tsx](file:///G:/Anydesk/website/src/components/three/RoundedPanel.tsx)). | Full monitor + smartphone bezel clearance verified in `audit_after_mob_home.png`. |

---

## 3. Accessibility, Error Resilience & Browser Checks

- **All 9 Routes (Desktop `1440×900` & Mobile `390×844` Touch):**
  - Routes tested: `/`, `/features`, `/downloads`, `/how-it-works`, `/docs`, `/security`, `/about`, `/contact`, `/beta`.
  - Observed `overflow: false`, `brokenImgs: 0`, consistent `65px` header height, zero `console.error`, zero `pageerror`, and zero HTTP `>= 400` or failed network requests across all 18 full-page visits.
  - Mobile touch verification confirmed hamburger menu open (`mobileNavOpen: true`) and touch tab switching (`turnTabVisible: true`).
- **Download Manifest Failure & Malformed Payload Testing:**
  - Simulated `HTTP 500` and malformed `{bad-json` responses for `/manifest/releases.json` via Playwright route interception on `/downloads`: UI fell back gracefully to preserved static RC2 metadata (`fallbackManifestWorked: true`, `malformedManifestWorked: true`, `noWebglErrors: []`).
  - Unit tests also verified `http://` and `javascript:` release URLs are stripped to `null` / `coming_soon`.
- **WebGL Context-Loss & Disabled WebGL Verification:**
  - Invoking `WEBGL_lose_context.loseContext()` on the live Hero canvas cleanly triggered the `webglcontextlost` listener in `R3FCanvasInner.tsx` and swapped seamlessly to `data-testid="webgl-fallback-hero"` (`fallbackNowVisible: true`, zero exceptions).
  - Running with `--disable-webgl --disable-webgl2` rendered static non-WebGL previews (`webgl-fallback-hero` & `webgl-fallback-connectivity`) with `0` errors.

---

## 4. Verification Summary (Post-Final-Edit)

- `npm run typecheck` (`tsc --noEmit`): **PASS** (exit `0`)
- `npx vitest run` ([App.test.tsx](file:///G:/Anydesk/website/src/App.test.tsx)): **9 / 9 PASS** (`0` warnings)
- `npm run build`: **PASS** (`7.79 s`)
- `npm audit --omit=dev`: **`found 0 vulnerabilities`** in runtime production dependencies
- Automated desktop (`1440×900`), mobile (`390×844`), light-theme (`/features`), WebGL context-loss, manifest error fallback, and `--disable-webgl` Playwright audit: **PASS** (exit `0`)

---

## 5. Remaining Notes

- **Three.js Core Chunk Warning (`683.19 kB`):** Vite still logs the `> 500 kB` informational note for `vendor-three` (minified ESM core of `three`, `175.97 kB` gzipped), loaded lazily only on WebGL-capable clients.
- **Dev Dependencies Audit:** `npm audit` reports `3` pre-existing dev-only vulnerabilities (`esbuild`/Playwright tooling); runtime production audit (`npm audit --omit=dev`) reports **`0` vulnerabilities**.
- **Deployment / Release Hold:** Website remains local on `feature/website-3d`; not deployed to Vercel, not pushed remotely, and binary download URLs remain disabled (`coming_soon`).
