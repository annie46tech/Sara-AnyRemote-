# AnyRemote — Signaling & E2E Security Protocol Specification (`v1.1`)

Aligned with **Phase 1.1 Technical Architecture Audit**.

---

## 1. Standard Cryptographic Primitives

- **Identity & Signatures:** **RFC 8032 Ed25519** (`32-byte` public key, `64-byte` signature).
- **Device ID Format:** `PREFIX-XXXX-XXXX` (`PC` or `MOB`), Crockford Base32 of first 40 bits of `SHA-256(Ed25519PublicKey)`.
- **Zero-Trust Signaling Envelope Sealing:** **RFC 9180 HPKE Base Mode** (`0x0020 DHKEM(X25519, HKDF-SHA256)`, `0x0001 HKDF-SHA256`, `0x0003 ChaCha20Poly1305`), output `[32-byte ephemeral enc][ciphertext][16-byte AEAD tag]`.
- **Control-Plane Transport:** Mandatory **TLS 1.3 (`wss://`)**, outbound-only from Windows Host.
- **Media & DataChannel Transport:** WebRTC **DTLS 1.2/1.3 + SRTP (`AEAD_AES_128_GCM`) + SCTP-over-DTLS**, pinned via **RFC 8122** `a=fingerprint:sha-256` inside Ed25519-authenticated SDPs.

---

## 2. Replay Protection & Signaling Negotiation Flow

1. Every incoming signed signaling envelope (`session_offer`, `ice_candidate`, `ice_restart`) is checked by `ReplayProtector` for `|now - timestamp| <= 60s` and uniqueness of `(FromDeviceId, Signature/Nonce)`.
2. **Mobile-Initiated `SAVPF` WebRTC Flow:**
   - Mobile client (`flutter_webrtc`) creates `"control"` (reliable ordered) and `"mouse-move"` (unordered, `maxRetransmits: 0`) DataChannels **before** `createOffer()`.
   - Mobile client sends HPKE-sealed + Ed25519-signed `UDP/TLS/RTP/SAVPF` Offer (`H264/90000`, `packetization-mode=1`).
   - Windows Host verifies pairing, replay window, and Ed25519 signature, calls `AcceptOfferAndCreateAnswerAsync`, and returns HPKE-sealed + Ed25519-signed SDP Answer.
   - Upon DTLS completion, both peers verify `RemotePeerDtlsFingerprint == expectedDtlsFingerprint`.
   - Over `"control"`, Host sends `session_challenge` (`24-byte` random nonce) and Mobile signs `session|{sessionId}|{clientId}|{nonce}` with Ed25519 before any video frame or `SendInput` injection is permitted.
3. **ICE Restart Recovery:** Mobile sends an HPKE-sealed `ice_restart` Offer; Host immediately calls `ReleaseAllInputs()`, updates remote/local SDP via `AcceptIceRestartOfferAsync`, and replies with a new Answer without requiring re-pairing.
