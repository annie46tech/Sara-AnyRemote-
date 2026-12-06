# Sara (AnyRemote) — Privacy Policy (Public Beta Draft)

> **NOTICE:** This document is an engineering **draft** prepared for legal review prior to public production launch. Placeholder contact and entity fields must be finalized by the operator before publishing.

**Product:** Sara (AnyRemote)  
**Version Applies To:** `0.2.0-beta.1` (Windows Host, Android Client, Browser Console, Website, Signaling Server)  
**Status:** Draft — Pending Legal Review & Operator Entity Registration

---

## 1. Overview & Privacy Architecture

Sara (AnyRemote) is designed around **end-to-end cryptographic device trust and peer-to-peer WebRTC transport**. Whenever two devices can reach each other directly (or via NAT traversal), desktop video frames and remote mouse/keyboard inputs flow directly between your devices protected by WebRTC **DTLS-SRTP**. Even when a TURN relay is required to traverse restrictive firewalls, DTLS-SRTP media encryption remains end-to-end between your Windows Host and your client device.

## 2. Categories of Data We Process

### A. Account & Authentication Data (`signaling-server`)
- **Email Address & Display Name:** Provided when registering an account on Sara Signaling / Web Console.
- **Password Hash:** Stored only as a salted `scrypt` hash (`N/r/p` per Node crypto parameters). Plaintext passwords are never stored or logged.
- **Session Refresh Hashes:** Opaque refresh tokens are stored as SHA-256 digests (`user_sessions`) so sessions can be revoked without storing raw tokens.

### B. Device Identity & Pairing Metadata
- **Public Keys Only:** Devices generate an **Ed25519** signing keypair and an **X25519** key-exchange keypair locally on your Windows PC, Android phone, or browser (`IndexedDB`). Only the **public keys** and derived Crockford device IDs (`PC-...`, `MOB-...`, `WEB-...`) are uploaded to `signaling-server`.
- **Private Keys Stay Local:** Private keys remain on your device (`DPAPI` on Windows, Android Keystore / secure storage on mobile, `IndexedDB` in the Browser Console) and are never transmitted to any server.
- **Device & Trust Metadata:** Device name, platform (`windows`, `android`, `web`), optional app version string, `last_seen_at` timestamp, trust-link state, and revocation records.

### C. Connection Signaling, Ephemeral ICE & Audit Logs
- **Signaling Envelopes:** Encrypted (`RFC 9180 HPKE`) SDP offers/answers and ICE candidates pass through the signaling WebSocket to set up WebRTC sessions.
- **Session Records:** Connection timestamps, connection outcome/end reason, and network path classification (`lan_direct`, `p2p_stun`, `turn_tls`, etc.).
- **Security Audit Events:** Authentication attempts, rate-limit events, pairing decisions, and device revocations.

### D. Website & Beta / Feedback Forms
- When the official website (`website/`) is connected to a live backend in production, submissions on `/beta` and `/contact` collect the name, email, and feedback text you explicitly submit. In the current static preview build without configured backend endpoints, those forms operate locally without storing server records.

## 3. Data We Do NOT Collect or Decrypt

- **Desktop Screen Video:** The signaling server cannot view, record, or decode WebRTC video streams.
- **Remote Keystrokes & Mouse Events:** Input events travel directly inside DTLS-encrypted WebRTC DataChannels between paired peers.
- **LAN-Only Usage:** When Windows Host is configured for `LanOnly` mode (default in Phase 1–2 installers), zero data leaves your local network.

## 4. Browser Storage Notice

The Sara Browser Console (`browser-client/`) keeps JWT access and refresh tokens strictly in JavaScript memory (`localStorage` and `sessionStorage` are not used for tokens). Signing and key-exchange keys reside in browser `IndexedDB` on your local origin and can be rotated/cleared in **Settings**.

## 5. Retention & Account/Device Deletion

- Replay nonces expire automatically (`120s` TTL cleanup).
- Revoked devices are retained in `device_revocations` solely to prevent unauthorized re-use of compromised public keys.
- Operators must provide a verified support/deletion contact channel (e.g., `privacy@<domain>`) prior to public launch to process GDPR/CCPA account deletion and export requests.
