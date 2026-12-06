# Sara (AnyRemote) — Private Beta Feedback & Opt-In Diagnostics Process

**Guiding Principle:** **Zero silent telemetry.** Diagnostic bundles and bug reports are strictly user-initiated, transparent, and redacted before transmission.

---

## 1. Opt-In Privacy & Redaction Rules

Any beta diagnostic report or feedback payload **MUST NEVER** include:
- Passwords, JWT access/refresh tokens, QR `code` secrets, or TURN shared secrets
- Private Ed25519 / X25519 keys (`DPAPI` blobs, Android keystore files, Browser `IndexedDB` key stores)
- Clipboard contents, screen video frames, keystroke logs, or raw mouse coordinates
- Full IPv4/IPv6 residential addresses beyond coarse connection classification (`lan_direct`, `p2p_stun`, `turn_tls`)

---

## 2. Standard Private Beta Bug Report Template

```markdown
### Environment
- **Component & Version:** (e.g. Windows Host `0.2.0-rc.1` / Android `0.2.0-rc.1+3` / Browser Console `0.2.0-rc.1`)
- **Device & OS:** (e.g. Windows 11 23H2 / Pixel 8 Android 15 / Firefox 159 on Windows)
- **Browser (if Web Console):** Name + Version
- **Connection Mode:** LAN Wi-Fi Direct / Cloud STUN P2P / Cloud TURN Relay

### Issue Summary
- **Frequency:** Always / Intermittent (~X of Y attempts) / Once

### Reproduction Steps
1. ...
2. ...

### Expected vs Actual Behavior
- **Expected:** ...
- **Actual:** ...

### Redacted Telemetry & Error Snippet (Optional, User-Reviewed)
- HUD Readout (Resolution / FPS / RTT / Bitrate / Loss%):
- Sanitized Log Lines (strip any email, IP, or query params before attaching):
```

---

## 3. Diagnostic Log Sanitization Checklist

1. Strip `Authorization: Bearer ...` and refresh tokens (signaling Fastify logger already redacts headers automatically).
2. Replace `email` strings and local/WAN IP addresses with `[REDACTED_EMAIL]` and `[REDACTED_IP]`.
3. Never attach `.dat`, `.jks`, `.keystore`, `.sqlite`, or `anyremote://pair?...` URI secrets.
4. Keep Windows host encoder/capture backend names (`WgcScreenCapturer`, `HardwareVideoEncoder`, `SwFallback`), error codes (`UNAUTHORIZED_SESSION`, `DEVICE_REVOKED`), and ICE state transitions (`connected`, `disconnected`, `failed`) intact for triage.
