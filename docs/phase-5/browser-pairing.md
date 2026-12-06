# Sara (AnyRemote) — Browser Device Pairing & Trust Management

## 1. Supported Pairing Workflows (`/pair`)

1. **QR / Pairing URI Verification (`anyremote://pair?v=1&...`)**
   - `parseAndVerifyPairingUri()` validates schema version, extracts host public keys (`hpub`, `hxpub`), checks `deriveDeviceId(hpub, 'PC') === hid`, and cryptographically verifies the host's `Ed25519` signature over `v1|<hid>|<hpub>|<hxpub>|<code>|<exp>|<ctrl>`.
   - Computes the exact 6-digit Short Authentication String (`computeShortAuthString` with `"anyremote-sas-v1"` prefix) matching Windows Host `PairingManager.cs`.
   - Requires explicit user checkbox confirmation before invoking `POST /api/v1/pairings` + `respond` to activate the trust link.
2. **Account-Linked Pairing**
   - Lists Windows Host devices owned by the signed-in user (`GET /api/v1/devices`), initiates `POST /api/v1/pairings`, and requires explicit approval confirmation (`Confirm & Trust` / `Reject`).

## 2. Trusted Device Management & Revocation

- `/dashboard`, `/pair`, and `/settings` expose:
  - **Device Revocation (`POST /api/v1/devices/:deviceId/revoke`):** Permanently revokes a compromised or lost PC/browser device, terminates active sessions, disconnects live WebSockets (`4003`), and blocks future connections.
  - **Trust-Link Revocation (`POST /api/v1/trust-links/revoke`):** Removes pairwise browser-to-host trust without disabling other paired mobile devices, dispatching `revoke_peer` to live sockets.
