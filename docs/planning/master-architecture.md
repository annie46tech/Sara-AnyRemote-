# AnyRemote — Master Ecosystem Architecture (Option C)

**Architecture Status:** Planning & Design Specification (Implementation Paused Pending Review)  
**Target Direction:** Option C — Complete Cross-Platform Remote Desktop Ecosystem

---

## 1. Product Vision & Ecosystem Components

AnyRemote expands from a local Windows ↔ Android remote desktop core into a complete, zero-trust public software platform comprising six integrated components:

1. **Windows Host Desktop Agent (`host-windows/`, existing):** `.NET 10` WPF system tray host performing hardware-accelerated desktop capture/H.264 encode (`AMDh264Encoder`/NVENC/QSV/MFT), WebRTC streaming (`SIPSorcery`), and safe Win32 input injection. **Preserved intact**, connecting outbound-only to WAN signaling over TLS 1.3 `wss://`.
2. **Android Mobile Client (`mobile-client/`, existing):** Flutter client (`flutter_webrtc`, hardware MediaCodec H.264, Keystore identity, touch/trackpad/keyboard gestures) supporting both LAN direct Wi-Fi and future WAN STUN/TURN sessions. **Preserved intact.**
3. **Browser Remote Desktop Client (`website/src/remote-client/`, new):** Zero-install React + TypeScript web client embedded inside the web portal, communicating directly with the Windows Host using native WebRTC APIs, WebAudio-free low-latency `<video>`, Pointer Lock / normalized coordinate mapping, and the exact `v1` binary wire protocol.
4. **Official Product Website & Verified Download Portal (`website/`, new):** Modern responsive React + TypeScript application hosting landing pages, feature showcase, verified Windows/Android download center, documentation, security whitepaper, and contact/feedback.
5. **User Accounts & Device Registry (`website/` + `backend/`, new):** Authenticated user portal for linking personal Windows PCs (`PC-XXXX-XXXX`), managing trusted mobile/browser endpoints, viewing online status, and remotely revoking compromised devices.
6. **Public Beta Testing & Developer Analytics Platform (`website/` + `backend/`, new):** Strictly consent-gated telemetry pipeline tracking aggregate performance (latency, FPS, bitrate, packet loss, codec health), crash diagnostics, version rollout health, and structured user bug reports.

---

## 2. High-Level System Architecture

```mermaid
flowchart LR
    subgraph ClientTier["Clients (Local Wi-Fi or Public Internet)"]
        AND["Android App (Flutter WebRTC)\nMOB-XXXX-XXXX"]
        WEB["Browser Client (Native WebRTC)\nWEB-XXXX-XXXX"]
        PORTAL["Official Website & Dashboard\n(React + TypeScript SPA)"]
    end

    subgraph EdgeCloud["Cloud Platform (TLS 1.3 / HTTPS / WSS)"]
        CDN["Static CDN / Edge Proxy\n(HTTPS + R2 Downloads)"]
        API["Fastify REST API\nAuth, Devices, Beta, Releases"]
        SIG["Fastify WSS Signaling Broker\nBlind HPKE Relay + TURN Minting"]
        PG[("PostgreSQL 16\nUsers, Devices, Releases, Beta")]
        RED[("Redis 7\nPresence, Nonces, Rate Limits")]
    end

    subgraph MediaRelay["Media Traversal"]
        TURN["coturn Cluster\nSTUN + TURN UDP/3478 & TLS/443"]
    end

    subgraph UserPC["User Home / Office LAN (Zero Inbound Ports)"]
        HOST["Windows Host (AnyRemote.TrayApp)\nPC-XXXX-XXXX | D3D11 + AMF + SIPSorcery"]
    end

    PORTAL <-->|"HTTPS JSON"| CDN
    CDN <--> API
    AND <-->|"WSS (Ed25519 + HPKE)"| SIG
    WEB <-->|"WSS (JWT + Ed25519 + HPKE)"| SIG
    HOST -->|"Outbound-Only WSS"| SIG

    API <--> PG
    API <--> RED
    SIG <--> RED
    SIG <--> PG

    AND <-->|"Direct LAN / P2P SRTP"| HOST
    WEB <-->|"P2P SRTP / DataChannels"| HOST
    AND <-->|"DTLS-SRTP via Relay"| TURN
    WEB <-->|"DTLS-SRTP via Relay"| TURN
    HOST <-->|"DTLS-SRTP via Relay"| TURN
```

### Key Architectural Invariants
- **Control Plane vs. Data Plane Separation:** Websites, REST APIs, PostgreSQL, and Redis never touch video frames, input packets, clipboard text, or WebRTC DTLS session keys.
- **Zero-Trust Relay Blindness:** Remote signaling (`wss://`) brokers **HPKE-sealed (`X25519` + `ChaCha20Poly1305`) and Ed25519-signed** SDPs/ICE candidates between paired devices. Neither PostgreSQL nor Node.js ever possesses device private keys.
- **Defense-in-Depth Authorization:** Remote connection requires **both** cloud authorization (valid account + registered `device_trust_links` + valid TURN HMAC lease) **and** cryptographic host-side trust (`DpapiTrustStore` active `Ed25519` peer verification + DataChannel 24-byte nonce challenge + optional Windows interactive session confirmation).
- **No Direct Host Internet Exposure:** Windows Host **never** binds public internet ports (`LanSignalingServer` remains strictly for local subnet Wi-Fi; remote sessions always use outbound `wss://` + ICE/TURN).

---

## 3. Proposed Technology Choices & Rationale

| Layer | Selection | Rationale |
| :--- | :--- | :--- |
| **Frontend Website, Portal & Browser Client** | **React 19 + TypeScript + Vite** | Unified SPA for marketing site + account dashboard + Browser Remote Desktop; zero SSR server attack surface for static shell; trivial CDN deployment; strong TypeScript safety for binary `DataView` protocol codecs and WebRTC state machines. |
| **Styling & UI System** | **Tailwind CSS + Radix UI Primitives** | Clean dark/light semantic tokens matching existing AnyRemote Android & WPF Fluent aesthetic; accessible modals, tables, tabs, and restrained motion without heavy runtime bloat. |
| **Browser Crypto** | **WebCrypto + `@noble/curves` + `@noble/ciphers`** | Standardized Ed25519/X25519/HKDF-SHA256 + ChaCha20-Poly1305 matching Windows/Dart RFC 9180 HPKE byte-for-byte without WASM bloat or non-standard crypto. |
| **Backend API & Signaling** | **Node.js 22 + Fastify 5 + `@fastify/websocket` + Zod** | High-throughput event loop for concurrent WebSocket signaling heartbeats, native schema validation via Zod, modular plugin isolation (`api`, `ws`, `beta`, `releases`). |
| **Primary Relational DB** | **PostgreSQL 16** | ACID transactions for accounts, device trust links, consent ledger timestamps, release artifacts, and crash reports; native `UUID`, `TIMESTAMPTZ`, and JSONB indexing. |
| **Ephemeral State & Rate Limiting** | **Redis 7** | Sub-millisecond TTL storage for auth nonces, sliding-window rate limiters, online PC presence heartbeats (`SETEX 45s`), and multi-instance signaling pub/sub. |
| **NAT Traversal / Relay** | **`coturn` (UDP 3478 + TLS 443)** | Industry-standard open-source STUN/TURN supporting ephemeral RFC 5766 HMAC-SHA1 secrets and TLS-wrapped fallback over port `443` for restrictive corporate/cellular firewalls. |
| **Binary Distribution** | **Cloudflare R2 / S3 + CDN** | Zero-egress (R2) global delivery of signed Windows `.msi`/`.exe` installers and Android `.apk` files with immutable SHA-256 checksums. |

---

## 4. Clean Repository Folder Structure (Preserving Existing Code)

No existing folders (`host-windows/`, `mobile-client/`, `shared/`, existing `docs/`) are moved or rewritten. New components live cleanly in dedicated directories:

```text
g:\Anydesk\
├── docs/
│   ├── architecture.md               # Existing Phase 1.1 doc (preserved)
│   ├── protocol-spec.md              # Existing protocol spec (preserved)
│   ├── progress-checklist.md         # Existing checklist (preserved)
│   └── planning/                     # Option C architecture specs (this phase)
├── host-windows/                     # Existing .NET 10 Windows Host (preserved)
├── mobile-client/                    # Existing Flutter client (preserved)
├── shared/                           # Existing binary wire specs & vectors (preserved)
├── website/                          # NEW: React + TypeScript Website, Dashboard & Browser Client
│   ├── src/
│   │   ├── pages/                    # Home, Features, Downloads, Docs, HowItWorks, Security, Beta, Contact, Auth, Dashboard
│   │   ├── remote-client/            # Browser WebRTC client, WireCodec TS, HPKE TS, PointerLock/Keyboard mapper
│   │   ├── components/               # Shared UI, ThemeProvider, ConsentModal, TelemetryCharts
│   │   ├── api/                      # Typed REST & WSS client hooks (no secrets in bundle)
│   │   └── content/                  # Versioned MDX/Markdown docs synced with protocol specs
│   ├── tests/                        # Vitest wire-vector & HPKE interop tests (against shared/wire-vectors.json)
│   └── package.json
└── signaling-server/                 # NEW: Node.js 22 + TypeScript + Fastify Backend & WSS Broker
    ├── src/
    │   ├── modules/
    │   │   ├── auth/                 # Argon2id registration, JWT, refresh tokens, MFA
    │   │   ├── devices/              # Device registry, trust links, pairing approval broker
    │   │   ├── signaling/            # WSS hub, Ed25519 auth challenge, blind envelope relay, TURN minting
    │   │   ├── beta/                 # Opt-in consent ledger, privacy-scrubbed telemetry, crash/bug intake
    │   │   ├── releases/             # Verified installer/APK metadata + SHA-256 verification
    │   │   └── analytics/            # Developer Beta Dashboard aggregations
    │   ├── db/                       # PostgreSQL migrations & Redis client
    │   └── security/                 # Rate limiters, replay checks, payload allowlist guards
    └── tests/
```

---

## 5. Website & Application Pages Summary

| Category | Route | Purpose |
| :--- | :--- | :--- |
| Public Marketing | `/` | Hero, value proposition (Zero-Trust, H.264 HW, Mobile + Browser + PC), live architecture visual, CTAs |
| Public Marketing | `/features` | Hardware video encoding, dual-channel low-latency input, NAT traversal, multi-platform overview |
| Downloads | `/downloads` | Verified Windows `.msi`/`.exe` & Android `.apk` releases with SHA-256, changelog, min specs, install guide |
| Education | `/how-it-works` | Visual walkthrough of pairing, HPKE signaling, STUN/TURN P2P, and DTLS-SRTP pipeline |
| Documentation | `/docs/*` | Getting started, Windows Firewall/UIPI guide, Android gesture guide, Browser shortcuts, FAQ |
| Trust | `/security` | Cryptographic primitives, privacy telemetry commitment, zero plaintext host exposure |
| Community | `/contact` | General inquiries, structured bug reports, feature requests |
| Auth | `/login`, `/register` | Email/password (Argon2id) + optional TOTP MFA; verified sessions |
| User Portal | `/dashboard` | Owned Windows PCs online status, Paired Mobile/Browser devices, Remote Session Launch, Instant Revoke |
| Web Remote | `/remote/:hostId` | Browser-based WebRTC desktop streaming, mouse/keyboard/scroll, fullscreen, live stats |
| Beta & Devs | `/beta` & `/dev/analytics` | Tester profile, installed app versions, explicit diagnostic consent toggle, developer metrics & crash viewer |
