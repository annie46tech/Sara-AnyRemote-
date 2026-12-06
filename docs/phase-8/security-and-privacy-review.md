# Sara (AnyRemote) — Phase 8 Security & Privacy Review

**Review Scope:** `host-windows/`, `mobile-client/`, `browser-client/`, `signaling-server/`, `website/`, `infra/`  
**Branch:** `feature/phase-8-private-beta`  
**Audit Date:** 2026-12-07

---

## 1. Access Control, Authentication & Safety Audit

| Control Domain | Audited Implementation | Status |
| --- | --- | --- |
| **Private Beta Registration Gate** | `SARA_REGISTRATION_MODE=invite_only` active by default (`env.ts`). Registration without invite returns `403 INVITE_REQUIRED`; bad/expired/revoked/used/wrong-email invites return `403 INVITE_INVALID`. | **Verified (`signaling.test.ts` 14/14)** |
| **Windows Host Consent & Visibility** | `App.xaml.cs` + `MainViewModel.cs` keep `RequireSessionConfirmation = true` and `ShowActiveSessionBanner = true` (`PrivacyBannerWindow`, `ApprovalDialog`, Tray Icon visual status, `Emergency Disconnect All`). No silent unattended remote control exists. | **Code Audited** |
| **Emergency Lockout & Cleanup** | `ReleaseAllInputs()` fires unconditionally on `blur`, `pagehide` tab refresh/close, `session_terminate`, host `DisposeAsync()`, ICE restart, and Android `AppLifecycleState.paused`. Device revocation closes active WS (`4003`) and deletes trust links. | **Verified** |
| **WebSocket Origin Guard (CSWSH)** | `signalingHub.ts` validates `Origin` on WS upgrade against `SARA_CORS_ORIGINS` (`HTTP 403` / `4003`), permitting non-browser native sockets cleanly. | **Verified** |
| **End-to-End Crypto & No Secret Leakage** | Ed25519 + X25519 keys stay local (`DPAPI`, Android Keystore/secure storage, browser `IndexedDB`); signaling envelopes sealed with RFC 9180 HPKE (`info="anyremote-signaling-v1"`); DTLS fingerprint verified; TURN HMAC-SHA1 secrets withheld from clients; browser JWTs memory-only (`localStorage.length === 0`). | **Verified** |
| **Diagnostics & Telemetry Privacy** | Fastify logs redact `authorization`/`cookie`; `/api/v1/metrics` exports aggregate counts and process CPU/RSS only (`admin`/`developer` auth required); feedback template mandates tester-reviewed redaction; zero silent client telemetry. | **Verified** |
| **Production JS Dependencies** | `npm audit --omit=dev` verified `0` vulnerabilities across `signaling-server/`, `browser-client/`, and `website/`. | **Verified** |
| **Legal Draft & Download Honesty** | Website keeps downloads in `Coming Soon`, clearly states invite-only pilot status, and preserves privacy policy & terms of use strictly as drafts (`docs/phase-6/`). | **Verified** |
