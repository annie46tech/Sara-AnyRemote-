# Sara (AnyRemote) — Phase 5 Browser Client Architecture

**Directory:** `browser-client/` (`sara-browser-client`, `0.2.0-beta.1`)  
**Stack:** React 18, TypeScript 5.7, Vite 6, Tailwind CSS, Radix UI (`@radix-ui/react-dialog`, `tabs`, `switch`, `tooltip`), React Router 7, `@noble/curves`, `@noble/ciphers`, `@noble/hashes`, Native Browser `RTCPeerConnection` & WebSockets.  
**Separation from Official Website:** `browser-client/` is an independent application from `website/` (`https://sara-anyremote-site.vercel.app`), linked cleanly via an optional `VITE_WEB_APP_URL` entry point and prepared for future subdomain routing (`www` / `app` / `api` / `signal`).

---

## 1. Module Architecture

```text
browser-client/src/
├── config/env.ts              # Environment profiles (localDev, cloudStaging, production) + HTTPS/WSS guard
├── crypto/
│   ├── baseCodecs.ts          # Base64Url & UTF-8 helpers
│   ├── identity.ts            # Ed25519 + X25519 keys, Crockford WEB-XXXX-XXXX ID, IndexedDB keystore, SAS
│   ├── hpke.ts                # RFC 9180 HPKE Base Mode (X25519 + HKDF-SHA256 + ChaCha20-Poly1305)
│   └── pairingUri.ts          # anyremote://pair?v=1&... parser + Ed25519 signature verification
├── protocol/
│   ├── wireCodec.ts           # Little-Endian v1 binary frame encoder/decoder (0x01–0x08)
│   └── keyMap.ts              # KeyboardEvent.code -> Win32 VK + scanCode, wheel normalization, canvas mapper
├── api/saraApi.ts             # Typed REST client for signaling-server/ (/api/v1/*)
├── context/AuthContext.tsx    # Strictly memory-only JWT/refresh state + expiry timer + IndexedDB identity
├── rtc/remoteSessionManager.ts# WebSocket auth -> RTCPeerConnection SAVPF offerer -> DataChannels -> Input & stats
├── components/AppShell.tsx    # Console header, WEB ID badge, session timer, Sign Out
└── pages/
    ├── LoginPage.tsx          # Sign In / Create Account + environment selector
    ├── DashboardPage.tsx      # Registered devices, online/offline status, Connect/Revoke, recent sessions
    ├── PairingPage.tsx        # QR URI + SAS confirmation & account host pairing + trust-link revocation
    ├── RemoteSessionPage.tsx  # Responsive desktop viewer, HUD telemetry, mouse/keyboard/scroll/touch controls
    └── SettingsPage.tsx       # Display/input defaults, connection URLs, key rotation, trusted devices
```

---

## 2. Subdomain Architecture Proposal (No Domain Purchased Yet)

| Proposed Hostname | Component | Deployment Target |
| --- | --- | --- |
| `www.<domain>` | `website/` (Marketing, Docs, Downloads) | Vercel (already live at `https://sara-anyremote-site.vercel.app`) |
| `app.<domain>` | `browser-client/` (Sara Web Remote Console) | Vercel (`browser-client/vercel.json`) |
| `api.<domain>` | `signaling-server/` REST API | Container PaaS / VPS |
| `signal.<domain>` | `signaling-server/` WebSocket Signaling Hub | Container PaaS / VPS (same origin/host behind TLS) |
