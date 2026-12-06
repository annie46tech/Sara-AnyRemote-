# Sara (AnyRemote) — WebSocket Signaling Protocol Specification

**Protocol Version:** `v1` (`SignalingEnvelope`)  
**Endpoints:** `ws(s)://<host>/ws` and versioned alias `ws(s)://<host>/v1/ws`  
**Compatibility Target:** `host-windows/src/AnyRemote.Network/Signaling/SignalingClient.cs` & `SignalingMessages.cs`, `mobile-client/lib/core/protocol/signaling_messages.dart`

---

## 1. Wire Envelope Schema

Every WebSocket frame carries a UTF-8 JSON object matching `SignalingEnvelope`:

```json
{
  "type": "session_offer",
  "from": "MOB-XXXX-XXXX",
  "to": "PC-XXXX-XXXX",
  "sessionId": "sess_01...",
  "nonce": "base64url-nonce",
  "signature": "base64url-ed25519-sig",
  "sealedPayload": "base64url-hpke-ciphertext",
  "payload": "{...optional JSON string...}",
  "iceServers": [],
  "timestamp": 1796580000
}
```

### Size & Validation Limits
- Maximum incoming frame size: `65,536` bytes (enforced at WebSocket server configuration).
- Maximum timestamp skew for signed messages: `±60` seconds (`Math.abs(nowSec - timestamp) <= 60`).
- Invalid JSON, unknown `type`, spoofed `from`, or unauthenticated envelopes receive an explicit `error` envelope and do not relay.

---

## 2. Connection Lifecycle & Authentication Flow

```mermaid
sequenceDiagram
    participant C as Device (Windows Host / Android)
    participant S as Sara Signaling Server
    C->>S: WebSocket Connect (/ws)
    C->>S: { type: "register", from: deviceId, payload: "{deviceId, deviceName, platform, ed25519Pub, x25519Pub}", timestamp }
    S->>S: Verify Crockford DeviceId == DeriveDeviceId(ed25519Pub, prefix)<br/>Check not revoked in SQLite
    S-->>C: { type: "auth_challenge", nonce: "<32-byte b64u>", timestamp }
    C->>C: Sign UTF-8 "auth|" + deviceId + "|" + nonce + "|" + ts
    C->>S: { type: "auth_response", from: deviceId, nonce, signature, timestamp }
    S->>S: Verify replay protection + Ed25519 signature<br/>Upsert device record & mark socket online
    S-->>C: { type: "auth_ok", to: deviceId, timestamp }
```

### Unregistered / Anonymous Sockets
- Any socket failing to complete `register` -> `auth_response` within `authTimeoutMs` (default `10000 ms`) is closed with code `4001` (`Authentication timeout`).
- Any revoked device (checked against `device_revocations` + `devices.revoked_at`) is rejected immediately on `register` / `auth_response` with `4003` (`Device revoked`).

---

## 3. Envelope Routing & Authorization Rules

Once authenticated as `conn.deviceId`:

| `type` | Required Fields | Server Authorization Checks | Delivery Behavior |
| --- | --- | --- | --- |
| `ping` | `timestamp` | Authenticated socket | Replies `{ type: "pong", timestamp }` and refreshes `last_heartbeat_at`. |
| `pair_request` | `to`, `payload` | `from === conn.deviceId`; target not revoked; creates/records pending `pairing_requests` row (`expires_at <= now + 120s`). | Relays blind `pair_request` to target device if online; otherwise returns `error` (`peer_offline`). |
| `pair_approved` | `to`, `payload` | `from === conn.deviceId` (host); marks pending `pairing_requests` approved, inserts/activates `device_trust_links`. | Relays `pair_approved` (containing host `sealedPayload` / SAS details) to client. |
| `pair_rejected` | `to` | `from === conn.deviceId`; marks `pairing_requests` rejected. | Relays `pair_rejected` to client. |
| `session_offer` | `to`, `sessionId` | `from === conn.deviceId`; active `device_trust_links` exists between host and client (not revoked); validates session state & creates `sessions` row (`requested`); injects `IceConfigProvider` policy (`[]` / configured STUN in Phase 3). | Relays `session_offer` to target host. |
| `session_answer` | `to`, `sessionId` | Sender is participant of `sessionId`; updates `sessions.state = 'active'`. | Relays `session_answer` to client. |
| `session_rejected` | `to`, `sessionId` | Sender is participant of `sessionId`; updates `sessions.state = 'rejected'`. | Relays `session_rejected` to peer. |
| `session_terminate` | `to`, `sessionId` | Sender is participant (`host_device_id` or `client_device_id`); marks `sessions.state = 'terminated'`. | Notifies peer so Windows triggers `ReleaseAllInputs()`. |
| `ice_candidate` / `ice_restart` | `to`, `sessionId` | Active/negotiating session owned by `conn.deviceId` & target peer (`device_trust_links` non-revoked). | Blind relay; server inspects neither `sealedPayload` nor `sdp`. |
| `revoke_peer` | `to` | `from === conn.deviceId`; revokes trust link & writes `device_revocations` + audit event; terminates active sessions with target peer. | Sends `revoke_peer` notice and disconnects revoked socket if applicable. |

---

## 4. Heartbeats, Stale Eviction & Reconnection

- **Client Heartbeats:** Clients send `ping` periodically (recommended every `15s`–`25s`, matching `ClientWebSocket.KeepAliveInterval = 20s`). Protocol WebSocket `pong` frames and JSON `ping` envelopes both refresh `lastSeenAt`.
- **Stale Timeout:** A configurable sweep interval checks `now - lastHeartbeatAt > heartbeatTimeoutMs`. Stale connections are terminated (`4008 Heartbeat timeout`) and marked `offline` cleanly.
- **Reconnection:** When the same `deviceId` authenticates cleanly on a fresh WebSocket (e.g., Windows `SignalingClient.cs` exponential backoff), the server replaces the prior socket mapping cleanly (closing the superseded socket with `4009 Superseded by new connection`) while preserving database `devices`, pairings, and audit records.
