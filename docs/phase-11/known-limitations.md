# Sara (AnyRemote) — Known Limitations & Zero-Cost Scope (`0.2.0-rc.1` / `rc.2`)

**Phase:** 11 — Zero-Cost Deployment & Connectivity Optimization  
**Budget Enforced:** **₹0 (`$0.00`)**

---

## 1. Explicit Limitations Under ₹0 Budget

1. **No Public Cloud Signaling or Paid TURN Relay Deployed:**
   - Under strict ₹0 spend, Sara does not operate a public always-on cloud VPS or paid Coturn relay.
   - Public STUN (`stun:stun.l.google.com:19302` / `stun:stun.cloudflare.com:3478`) can discover reflexive public IPs on permissive/full-cone NATs, **NOT** symmetric carrier NAT (`4G/5G` CGNAT) or UDP-blocked enterprise firewalls. Those cases cleanly surface *"TURN relay required but unavailable"* rather than hanging or silently proxying through untrusted relays.
2. **Physical Android Hardware Unverified (`Pending`):**
   - `adb devices -l` confirmed **`0` physical Android phones attached**. Real OEM install, camera QR scan, MediaCodec decode, OEM Doze/background resume, and cellular handoff remain **Not Tested** on physical phones.
3. **Windows Authenticode Signature Absent (`NotSigned`):**
   - Without paid code signing (`~$9.99/mo` Azure Artifact Signing or commercial OV/EV certificate), Windows SmartScreen warns on internet-downloaded `.exe` installers. Installers must remain offline/internal with verified SHA-256 checksums.
4. **Browser WebRTC Support Boundary:**
   - **Verified Pass:** Desktop Chrome, Microsoft Edge, and Mozilla Firefox.
   - **Explicit Unsupported Guard:** Windows Playwright WebKit (`win-cairo`) lacks `RTCPeerConnection` and renders Sara's unsupported-browser banner cleanly. Physical macOS/iOS Apple Safari hardware remains untested.
5. **Browser LAN HTTP Secure Context Constraint:**
   - Chromium disables `crypto.subtle` WebCrypto APIs on unencrypted `http://<LAN-IP>:port` URLs (outside `http://127.0.0.1` / `localhost` / `https://`). Accessing the Browser Console directly from another LAN PC requires local TLS (`Caddy` / Tailscale HTTPS) or running the console on localhost pointed at `ws://<LAN-IP>:8787/ws`.
6. **System Audio Forwarding Out of Scope:**
   - Video (`H.264`) + Win32 keyboard/mouse + clipboard sync operate end-to-end; system audio capture/Opus forwarding is deferred past `0.2.0-rc`.
7. **Legal Draft Status:**
   - [privacy-policy-draft.md](file:///G:/Anydesk/docs/phase-6/privacy-policy-draft.md) and [terms-of-use-draft.md](file:///G:/Anydesk/docs/phase-6/terms-of-use-draft.md) remain `Draft` pending legal counsel sign-off.
