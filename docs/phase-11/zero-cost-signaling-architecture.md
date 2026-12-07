# Sara (AnyRemote) — Zero-Cost Signaling Architecture

**Phase:** 11 — Zero-Cost Deployment & Connectivity Optimization  
**Budget:** **₹0** | **Security Posture:** Zero-Trust controls fully preserved (`invite_only`, Ed25519, HPKE, rate limits, revocations, redacted audit logs)

---

## 1. Supported Zero-Cost Signaling Operating Modes

Sara supports four zero-cost signaling patterns without disabling any security mechanism:

| Mode | Configuration | Transport Encryption | Ideal Scenario | Implemented / Verified |
| :--- | :--- | :--- | :--- | :--- |
| **1. Local Loopback (`localDev`)** | `HOST=127.0.0.1`, `http://127.0.0.1:8787`, `ws://127.0.0.1:8787/ws` | Loopback local trust (WebCrypto secure context in Chrome/Edge/Firefox) | Single-PC local audit, E2E verification, Host debugging | **Implemented & Tested (`PASS`)** |
| **2. Dedicated LAN Signaling (`HOST=0.0.0.0`)** | `ws://<detected-lan-ipv4>:8787/ws` (e.g. detected DHCP Wi-Fi IPv4 `192.168.1.35`) | Outer Ed25519 auth + inner RFC 9180 HPKE SDP/ICE sealing + DTLS-SRTP media | Multiple PCs / Android phones on the same home/office Wi-Fi or Ethernet | **Implemented & Tested (`lan_connectivity_test.mjs`: `PASS`)** |
| **3. Windows Host Built-In LAN Listener (`LanOnly`)** | `MdnsAdvertiser` (`_anyremote._tcp.local`) + `LanSignalingServer` + QR manual pairing | Out-of-band QR / 6-digit SAS pairing + Ed25519 challenge-response + DTLS-SRTP | Zero-server peer-to-peer Wi-Fi / LAN Windows Host ↔ Android Client | **Implemented & Unit/Interop Tested (`PASS`)** |
| **4. Manual HTTPS/WSS Tunnel (`trycloudflare` / Tailscale Serve)** | Ephemeral `wss://*.trycloudflare.com/ws` + strict `SARA_CORS_ORIGINS` | TLS 1.3 WebSocket + `SARA_REGISTRATION_MODE=invite_only` + HPKE/DTLS | Temporary cross-network testing without opening router ports or renting a VPS | **Design & Client Support Ready (`External tunnel live run: Not Tested`)** |

---

## 2. Preserved Security Controls Across All Zero-Cost Modes

None of the local/LAN optimizations weaken signaling defense-in-depth:
- **`SARA_REGISTRATION_MODE=invite_only` remains the default** — uninvited public signups return `403 INVITE_REQUIRED`.
- **CSWSH `Origin` validation** enforces `SARA_CORS_ORIGINS` for browser WebSocket upgrades (`403`/`4003`), while native Windows/Android clients authenticate via Ed25519 signatures.
- **Replay protection (`replay_nonces`)**, **owner/admin device & account revocation (`4003` WS cutoff)**, **rate limiting**, and **secret-redacted audit logs** remain unconditionally active.
- **Browser Secure Context Note:** Modern browsers disable `crypto.subtle` (WebCrypto Ed25519/HPKE) on plain unencrypted `http://192.168.x.x` LAN origins; load the Browser Console from `http://127.0.0.1` (for local desktop usage) or over local HTTPS (`Caddy` / Tailscale HTTPS) when pointing `API Base URL` / `Signaling WS URL` at a LAN peer IP.
