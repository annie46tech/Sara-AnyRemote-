# Sara (AnyRemote) — Terms of Use (Public Beta Draft)

> **NOTICE:** This document is a pre-launch legal **draft** prepared for counsel review before opening Sara (AnyRemote) to public production users.

**Product:** Sara (AnyRemote)  
**Version:** `0.2.0-beta.1`  
**Status:** Draft — Pending Legal Review

---

## 1. Acceptance & Public Beta Nature

By downloading, installing, or using Sara (AnyRemote) — including the Windows Host, Android Client, Browser Console, and Signaling services — during the **Public Beta (`0.2.0-beta.1`)**, you acknowledge that the software is pre-release beta software and may contain defects, interruptions, or breaking protocol updates prior to `1.0.0`.

## 2. Authorized Remote Control Only

Sara grants real-time screen capture and keyboard/mouse input control over paired Windows computers. You represent and warrant that you will **only** install, pair, and connect to systems that you own or for which you have explicit authorization from the system owner.

- Unauthorized access, surveillance, credential harvesting, or unattended remote tampering is strictly prohibited.
- Operators may suspend or revoke accounts and device registrations detected abusing signaling quotas, attempting replay attacks, or attempting unauthorized peer probing.

## 3. Cryptographic Custody & Pairing Responsibility

- Pairing relies on physical or out-of-band verification of a QR code URI (`anyremote://pair?...`), 6-digit Short Authentication String (`SAS`), or account ownership confirmation.
- If a paired phone, browser profile, or Windows machine is lost, stolen, or compromised, you agree to immediately invoke **Revoke Device** from the Windows Host tray/console, Browser Dashboard, or API (`POST /api/v1/devices/:deviceId/revoke`) to terminate active sessions and block future signaling use.

## 4. Service Availability & High-Risk Environments

- During beta operation, signaling availability, STUN/TURN relay capacity, and WebSocket concurrency may be rate-limited or interrupted for maintenance.
- Sara is **not** designed or certified for safety-critical, life-support, medical, aviation, or industrial process control systems where delayed input or video loss could cause physical harm or property damage.

## 5. Software Integrity & Code Signing Notice

Only install Sara binaries verified via the official SHA-256 digests listed on `/downloads`. Beta Windows builds (`AnyRemote-Host-Setup-0.2.0-beta.1.exe`) currently lack commercial Authenticode signatures (`Authenticode: NotSigned`) and are withheld from public download until commercial EV/OV signing is in place.

## 6. Feedback & Beta Submissions

Bug reports, performance telemetry reports, and usability feedback voluntarily submitted through beta channels may be used to diagnose issues and improve Sara without financial obligation.

## 7. Governing Law & Operator Details (Placeholder)

Operator Entity Name, Registered Jurisdiction, Support Email, and Abuse Contact must be inserted here prior to public launch.
