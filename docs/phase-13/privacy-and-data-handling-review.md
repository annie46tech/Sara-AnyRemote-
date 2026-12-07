# Sara (AnyRemote) — Phase 13 Privacy & Data-Handling Final Review

**Phase:** 13 — Hardware Validation, Free Distribution & Release Readiness  
**Legal Document Status:** **DRAFT ONLY** — [privacy-policy-draft.md](file:///G:/Anydesk/docs/phase-6/privacy-policy-draft.md) and [terms-of-use-draft.md](file:///G:/Anydesk/docs/phase-6/terms-of-use-draft.md) remain clearly marked Draft awaiting professional legal review prior to public launch.

---

## 1. Zero-Data-Overcollection & Telemetry Audit

- **No Silent Telemetry:** Zero external analytics SDKs (Google Analytics, Sentry, Mixpanel, Crashlytics) are bundled into Windows Host, Android Client, Browser Console, Signaling Server, or Website.
- **Zero Server Media Visibility:** WebRTC video frames (`H.264`) and remote keyboard/mouse/clipboard events flow directly over DTLS-SRTP between paired devices (`Direct LAN (host)` / `P2P`).
- **Self-Service Rights Live in API:** `GET /api/v1/auth/export` returns caller metadata without credentials; `DELETE /api/v1/auth/account` verifies password, erases user rows & refresh sessions, scrubs device hostnames to `'Deleted Device'`, revokes keys (`4003` WS disconnect), and keeps only non-PII public-key revocation tombstones.
- **Automated Retention Cleanup:** `DatabaseStore.runRetentionCleanup()` purges expired `replay_nonces` (`120s` TTL) and unapproved pairings older than `24h`.
- **User Data Preservation During Uninstall:** Verified during Phase 12 uninstall tests that `%LocalAppData%\AnyRemote` user identity and trust store remain untouched on uninstallation (`UserDataPreserved=True`) unless manually deleted by the user.
