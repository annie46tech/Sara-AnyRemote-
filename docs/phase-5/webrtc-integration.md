# Sara (AnyRemote) — Browser WebRTC & Signaling Integration

**Core Implementation:** `browser-client/src/rtc/remoteSessionManager.ts`

---

## 1. Existing Protocol Reuse (Zero Parallel Protocol)

1. **Browser as SDP Offerer (`SAVPF`):** Matches Android `RemoteSessionController` so Windows `RemoteDesktopSession.cs` handles browser and mobile connections uniformly.
2. **STUN/TURN Configuration:** Fetches ephemeral credentials from `GET /api/v1/ice-config` immediately before `createPeerConnection()` (`buildRtcIceServers` merges server-minted descriptors with optional `fallbackStunUrls`). Raw TURN shared secrets never reach the browser.
3. **Pre-Negotiated DataChannels & Codec Order:**
   - Creates `control` (`ordered: true`) and `mouse-move` (`ordered: false, maxRetransmits: 0`) **before** `pc.createOffer()`.
   - Prioritizes `video/H264` via `RTCRtpReceiver.getCapabilities('video')` + `transceiver.setCodecPreferences(...)`.
4. **HPKE + Ed25519 Sealed Signaling:**
   - SDP offer, ICE candidates, and ICE restart offers are encrypted with RFC 9180 HPKE (`ChaCha20-Poly1305`) using the target Windows Host's `X25519` public key and signed with the browser's `Ed25519` key.
   - Incoming `session_answer` and `ice_candidate` envelopes verify host `Ed25519` signatures and answer SDP DTLS fingerprints before completing DataChannel `session_auth`.
5. **Reconnection & Teardown:**
   - ICE `disconnected` triggers automatic `releaseAllHeldInputs()` + `requestIceRestart()`.
   - Clicking `Disconnect` or navigating away triggers `session_terminate` signaling and unconditional input release.
