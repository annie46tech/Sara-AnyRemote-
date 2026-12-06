# AnyRemote — Security & Dependency Audit

**Audit Date:** 2026-12-07  
**Scope:** Windows Host (`host-windows/`), Android Mobile Client (`mobile-client/`), Official Website (`website/`), Signing Keys & Workspace Hygiene

## 1. Authentication, Pairing & Encryption Review

1. **Device Identity (`Ed25519` + `X25519`)**
   - **Windows Host (`DpapiTrustStore.cs`):** Stores the host `Ed25519` / `X25519` identity and trusted client registry encrypted via Windows DPAPI (`ProtectedData`, current-user scope) at `%LOCALAPPDATA%\AnyRemote\trust-store.dat`.
   - **Android Client (`trust_store.dart`):** Persists client keypairs and paired host records inside `FlutterSecureStorage`.
2. **QR Pairing & Mutual Trust (`PairingManager.cs`, `HpkeEnvelope.cs`)**
   - Generates single-use 120-second QR & manual pairing offers (`ExpiresAtUtc`, `Consumed` flag, constant-time `CryptographicOperations.FixedTimeEquals` comparison).
   - Validates client `DeviceId` derivation from `Ed25519` public key and verifies signature over `pair-req|...`.
   - Computes deterministic 6-digit Short Auth String (`ComputeShortAuthString`) for MITM visual confirmation.
   - Implements RFC 9180 HPKE Base Mode (`DHKEM(X25519, HKDF-SHA256)`, `HKDF-SHA256`, `ChaCha20-Poly1305`) for sealed signaling payloads.
3. **Signaling & Dual-Layer Session Authorization (`LanSignalingServer.cs`, `RemoteDesktopSession.cs`)**
   - WebSocket server issues random 32-byte challenge nonces (`auth_challenge`) and enforces replay protection (`ReplayProtector`).
   - WebRTC transport verifies peer DTLS fingerprint (`ondtlsstatechange`) against SDP expectation and closes the peer connection immediately on mismatch.
   - **DataChannel Auth Gate:** Both `"control"` and `"mouse-move"` DataChannels check `if (!_isAuthenticated) return;` until the client signs `session|<sessionId>|<peerDeviceId>|<nonce>` with its trusted `Ed25519` key (`session_auth`). Desktop capture (`StartCapturePipeline()`) and Win32 `SendInput` injection do not start before `session_auth` succeeds.
4. **Input Safety (`Win32InputInjector.cs`, `RemoteDesktopSession.cs`)**
   - Both ICE disconnect/failed/closed events (`onconnectionstatechange`) and DataChannel closure (`dc.onclose`) invoke `_inputInjector.ReleaseAllInputs()`, releasing every pressed mouse button mask and virtual key.

## 2. Secrets, Keystores & Signing Hygiene

- **Windows Code Signing:** No commercial Authenticode PFX certificate or private key is stored inside `g:\Anydesk\`. Verified `Get-AuthenticodeSignature` reports `Status: NotSigned` on both `AnyRemote-Host-Setup-0.2.0-beta.1.exe` and `AnyRemote.TrayApp.exe`.
- **Android Keystore Management:** Keystore generated externally at `%LOCALAPPDATA%\AnyRemote\signing\anyremote-release.jks` (never inside the repository). `mobile-client/android/key.properties` references it locally and is explicitly excluded via both root `.gitignore` and `mobile-client/.gitignore`.
- **Source Code Secret Scan:** Regex scan across `.cs`, `.dart`, `.ts`, `.tsx` found zero hardcoded private keys, passwords, API tokens, or `.env` secrets.

## 3. Website Security Posture (`website/`)

- **Security Headers (`public/_headers` & `index.html`):** Configures `Content-Security-Policy` (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'`, plus `frame-ancestors 'none'` in `_headers`), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and restrictive `Permissions-Policy`.
- **Theme Bootstrapping:** Executed synchronously in `src/main.tsx` before React hydration so zero inline `<script>` tags violate `script-src 'self'`.
- **Forms (`BetaPage.tsx`, `ContactPage.tsx`):** Require valid inputs and explicit consent; operate transparently in local **Development Mode** when `VITE_API_BASE_URL` is unset.

## 4. Third-Party Dependency Vulnerabilities

| Ecosystem | Command | Result | Notes |
| --- | --- | --- | --- |
| Windows Host (NuGet) | `dotnet list AnyRemote.Host.sln package --vulnerable --include-transitive` | **0 vulnerabilities** | Audited all 7 `.csproj` projects cleanly. |
| Website Production (`npm`) | `npm audit --omit=dev` | **0 vulnerabilities** | Upgraded `react-router-dom` from `^6.29.0` to `^7.13.0` during this audit, clearing 1 high + 1 moderate `react-router` advisories. |
| Website Dev Tooling (`npm`) | `npm audit` | **3 dev-only advisories** (1 moderate, 2 critical) | Isolated to `vitest` / `@vitest/mocker` / `tinypool` test runner devDependencies (requires breaking upgrade to `vitest@5.1.2`); not shipped in production `dist/`. |
| Android Client (`pub`) | `flutter analyze` + `flutter test` | **0 issues** | Standard official `flutter_webrtc`, `cryptography`, `flutter_secure_storage`, `flutter_riverpod`, `go_router`. |
