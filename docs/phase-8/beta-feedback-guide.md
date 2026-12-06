# Sara (AnyRemote) — Private Beta Tester Feedback & Triage Guide

**Submission Principle:** All feedback, crash dumps, and connection diagnostics are **strictly tester-initiated** and manually reviewed by the tester before sending. **No silent background telemetry** runs anywhere in Windows Host, Android Client, Browser Console, or Website.

---

## 1. Feedback Categories

1. **Bug Report** (UI glitch, input mapping issue, installer/update quirk)
2. **Connection Quality Report** (FPS drops, stuttering, NAT/TURN relay failure, high RTT)
3. **Device Compatibility Report** (GPU encoder quirk, Android OEM MediaCodec behavior, browser engine behavior)
4. **Crash / Hang Report**
5. **Security / Privacy Vulnerability Report** (escalated privately to operator contact; never posted publicly)
6. **Feature Request**

---

## 2. Minimal Non-Sensitive Submission Schema

| Field | Example | Redaction Guard |
| --- | --- | --- |
| `category` | `connection_quality` | Enum only |
| `component` | `windows-host` / `android-client` / `browser-console` | Enum only |
| `appVersion` | `0.2.0-rc.1` / `0.2.0-rc.1+3` | Public release string |
| `osAndArch` | `Windows 11 23H2 x64` / `Android 15 arm64` | No machine username or serial numbers |
| `browserEngine` | `Firefox 159.0` / `Chrome 158` / `N/A` | No extensions/cookies |
| `networkPath` | `Same Wi-Fi` / `Different Wi-Fi` / `Cellular 5G TURN` | No residential public IP |
| `errorCodeOrMessage` | `PEER_OFFLINE` / `RTCPeerConnection unavailable` | Strip JWT, email, invite codes, QR secrets |
| `reproSteps` | Numbered 1–4 steps | Tester-written |
| `expectedVsActual` | Expected vs observed behavior | Tester-written |

> **Never Attach:** `trust-store.dat`, `.jks`/`.keystore`, `key.properties`, `sara-signaling.sqlite`, `anyremote://pair?...` URIs, passwords, or `Authorization: Bearer` tokens.
