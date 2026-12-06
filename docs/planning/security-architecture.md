# AnyRemote — Ecosystem Security & Privacy Architecture

**Threat Model Scope:** Public Website, User Accounts, WSS Signaling Broker, `coturn` Relay, Browser WebRTC Client, Windows Host, Android Client, and Beta Telemetry Pipeline.

---

## 1. Non-Negotiable Security Principles

1. **Zero Public Exposure of Windows PC:** Windows Host **never** opens public internet listeners (`SignalingClient` dials outbound TLS 1.3 `wss://`; `LanSignalingServer` remains strictly LAN-only behind NAT/firewall).
2. **Defense in Depth (Cloud + Host Key Separation):** Compromise of a user's website password or cloud database alone **cannot** hijack a paired Windows PC without also defeating host-side cryptographic validation (`DpapiTrustStore`, Ed25519 signature verification, HPKE, DataChannel `session_challenge`, and interactive approval/privacy banner).
3. **Relay-Blind Media & Signaling:** `coturn` and WSS servers relay only encrypted DTLS-SRTP media/DataChannels (`AEAD_AES_128_GCM`) and RFC 9180 HPKE ciphertext envelopes.
4. **Explicit Diagnostic Consent:** Zero keystrokes, screenshots, clipboard data, or personal files ever leave the WebRTC DataChannel.

---

## 2. Authentication, Pairing & Session Authorization

### 2.1 User Account Authentication
- **Password Storage:** Argon2id (`memoryCost >= 64 MiB`, `timeCost >= 3`, `parallelism = 1`).
- **Session Tokens:** Short-lived JWT Access Token (`15 min`, signed EdDSA/RS256) + `HttpOnly; Secure; SameSite=Strict` Refresh Token (`7d` rolling with single-use family rotation; reuse revokes the entire token family).
- **Optional MFA:** Standard TOTP (RFC 6238) + backup recovery codes before remote WAN connection launch or device management actions.
- **No Frontend Secrets:** Zero API admin keys, TURN static secrets, DB strings, or signing secrets shipped inside `website/` JS bundles.

### 2.2 Device Pairing & Ownership Approval
- **Existing QR/Manual Pairing Preserved:** Windows `PairingManager` generates 120s single-use offers; client and host exchange Ed25519 + X25519 public keys and verify deterministic 6-digit SAS visually in `ApprovalDialog`.
- **Account-Linked Pairing (for Browser & Remote WAN):**
  - Windows `TrayApp` optionally links to the user's cloud account via short-lived 180s enrollment token (`host:enroll:{code6}`).
  - Browser (`WEB-XXXX-XXXX`) and Mobile (`MOB-XXXX-XXXX`) keys register to the same `owner_user_id`.
  - When initiating a remote session, **both** the cloud (`device_trust_links`) and local host (`DpapiTrustStore` + optional `ApprovalDialog`) authorize the session before video or input starts.

---

## 3. End-to-End Media & Control Encryption

| Plane | Protocol | Cipher / Guarantee | Fingerprint / Key Verification |
| :--- | :--- | :--- | :--- |
| **Control Signaling** | TLS 1.3 `wss://` + RFC 9180 HPKE | `DHKEM(X25519)` + `HKDF-SHA256` + `ChaCha20Poly1305` (`aad = sessionId`) + Ed25519 outer signature | Peer `ed25519Pub` & `x25519Pub` pinned in `DpapiTrustStore` / Keystore / IndexedDB |
| **Desktop Video Stream** | WebRTC SRTP-over-DTLS | DTLS 1.2/1.3 ECDHE + `AEAD_AES_128_GCM` | SDP `a=fingerprint:sha-256` pinned inside HPKE-sealed payload and verified on DTLS connect |
| **Input & Control** | SCTP-over-DTLS DataChannels | Encrypted identically inside DTLS association | Extra 24-byte `session_challenge` Ed25519 signature over `"control"` before `SendInput` unlocks |

---

## 4. `coturn` Security, SSRF Prevention & Abuse Controls

Unrestricted TURN servers are prime targets for bandwidth amplification and internal-network SSRF proxying. `coturn` **must** enforce all of the following before public remote access is enabled:

1. **Ephemeral Time-Limited HMAC Secrets (RFC 5766):**
   - Backend generates `username = "<expiryUnix>:<sessionId>:<clientDeviceId>"`, `credential = Base64(HMAC-SHA1(TURN_SHARED_SECRET, username))` with **`300s` TTL**, minted **only** when a verified trusted pair starts a session.
2. **Strict SSRF Peer IP Blocklist (`denied-peer-ip`):**
   - `turnserver.conf` explicitly blocks relaying to loopback, link-local (`169.254.0.0/16` cloud metadata!), RFC 1918 private ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), IPv6 ULA (`fc00::/7`), and multicast ranges (`no-multicast-peers`).
3. **Bandwidth & Allocation Quotas:**
   - Per-user relay quota (`max-bps`), per-session allocation cap, idle channel expiry, and `no-cli` + TLS 1.3 certificate (`turns:turn.anyremote.app:443`).

---

## 5. Session Revocation, Rate Limiting & Replay Protection

- **Instant Revocation:** Clicking **"Revoke"** in `/dashboard` or Windows `TrayApp`:
  1. Sets `device_trust_links.revoked_at = NOW()` / `devices.revoked_at = NOW()`,
  2. Pushes `revoke_peer` across Redis Pub/Sub to Windows Host's `SignalingClient`,
  3. Immediately terminates any live `RemoteDesktopSession` (`TerminateActiveSessionAsync` + `ReleaseAllInputs()`) and closes client WebSockets.
- **Rate Limits (Redis Token Buckets):**
  - Login / Register: `5 req / 15 min` per IP + account lockout/backoff.
  - Pairing requests / Enrollment codes: `5 req / min` per IP/user.
  - Signaling WebSocket messages: max `30 msg / 10s` per socket + `1 MB` frame ceiling.
  - TURN credential minting: max `10 leases / min` per user.
  - Feedback / Crash endpoints: `10 req / 10 min` + payload size caps (`<= 8 KB`).
- **Replay Protection:** Both Windows Host `ReplayProtector` and Backend Redis enforce `±60s` timestamp drift limits and single-use signature/nonce deduplication.

---

## 6. Privacy-Preserving Telemetry Guarantees

- **Opt-In Consent Gate:** Telemetry is **OFF by default**. Users explicitly toggle diagnostic sharing in `/beta` (and in future host/mobile settings) with clear disclosure.
- **Strict Allowlist Scrubbing:** Fastify Zod middleware drops/rejects any unrecognized JSON keys and regex-scrubs Windows usernames (`C:\Users\<user>\` -> `C:\Users\<REDACTED>\`) inside anonymized crash stack summaries.
- **Right to Withdraw:** Withdrawing consent disables future uploads immediately and purges prior user-linked telemetry/crash rows from PostgreSQL.

---

## 7. Mandatory Security Review Gate (Before Enabling Public WAN Access)

Public WAN signaling and `coturn` remain **disabled behind configuration flags** until verified against:
1. OWASP Top-10 web & API scan + CSP/XSS/CSRF audit on `website/`.
2. Automated `coturn` SSRF check confirming `denied-peer-ip` blocks `127.0.0.1`, `169.254.169.254`, and `192.168.x.x`.
3. Cross-account IDOR test ensuring User A cannot mint TURN credentials, observe presence, or send `session_offer` to User B's Windows PC.
4. Revocation latency & replay rejection integration tests.
