# Sara (AnyRemote) — End-User Installation, Pairing & Troubleshooting Guide (`0.2.0-rc.2`)

**Applies To:** Windows 10/11 Host (`AnyRemote-Host-Setup-0.2.0-rc.2.exe`), Android Client (`AnyRemote-Android-0.2.0-rc.2+4.apk`), and Sara Browser Console

---

## 1. Installing Sara (AnyRemote) Host on Windows 10 / 11

1. **Verify File Integrity (Required for Unsigned Beta Builds):**
   Download `AnyRemote-Host-Setup-0.2.0-rc.2.exe` strictly from an authorized operator channel, then run in PowerShell:
   ```powershell
   Get-FileHash .\AnyRemote-Host-Setup-0.2.0-rc.2.exe -Algorithm SHA256
   # Expected Digest: 4B4442ED1AFAEF223AF5F1B5A66D4E0837BA594FB03E740107752C60E622F2FD
   ```
2. **Run Installer (`Per-User`, No Admin Required):**
   - Double-click the verified installer. If Windows Defender SmartScreen displays *"Windows protected your PC"* because RC2 is currently `NotSigned`, click **More info -> Run anyway** *only* if the SHA-256 above matched identically.
   - Choose optional Start-with-Windows / Desktop shortcut tasks and finish installation.
3. **Launch AnyRemote Host:**
   - Start **AnyRemote Host** from the Start Menu. Note your Host Device ID (`PC-...`) and LAN status (`LAN 192.168.x.x`) in the tray window.

---

## 2. Installing the Android Client (`0.2.0-rc.2+4`)

1. Verify SHA-256 on your PC (`B813F2E86560D1C84FD0EDD76F2CB8B51F97497E95B2EA4E2BA959232D59C4C4`), transfer `AnyRemote-Android-0.2.0-rc.2+4.apk` over USB, and tap to install (enable *Install unknown apps* temporarily if prompted, then disable afterward).
2. *(Hardware Disclosure: RC2 APK compiled cleanly with APK Scheme v2 signatures; physical phone field verification remains pending.)*

---

## 3. Opening the Browser Console & Registering / Pairing

1. Open the **Sara Browser Console** in **Chrome**, **Microsoft Edge**, or **Mozilla Firefox** (Note: browsers without `RTCPeerConnection` show an unsupported-browser notice).
2. On the login screen:
   - Expand **Signaling Environment**: pick **Local Dev** for local/LAN testing (`http://<Host-LAN-IP>:8787`, `ws://<Host-LAN-IP>:8787/ws`), or **Production (HTTPS/WSS)** when using an approved TLS domain.
   - Use **Create Account** with your operator-issued single-use **Beta Invite Code** (`sara-beta-...`), or **Sign In** if already registered.
3. **Pair Device:**
   - Click **Pair / Show QR Code** on Windows Host.
   - Paste or scan the QR URI (`anyremote://pair?...`) in the Browser Console / Android Client.
   - Verify **Ed25519 Verified** and confirm that the **6-digit SAS code** matches identically on both screens before approving trust.

---

## 4. Approving Sessions, Connecting & Disconnecting

- Click **Connect** next to your trusted Windows Host.
- If **Require Session Confirmation** is enabled on the PC (default), click **Approve** on the Windows prompt when notified (`Host awaiting approval...` appears in browser after `3.5s`).
- A visible green/active indicator stays displayed in the Windows tray and session bar while remote control is active.
- Click **Disconnect** (browser/phone) or **End Session / Emergency Disconnect** (Windows Host) at any time to terminate WebRTC immediately and release all held keys (`ReleaseAllInputs()`).

---

## 5. LAN Limitations & Troubleshooting Common Errors

| Message / Symptom | Meaning | Solution |
| :--- | :--- | :--- |
| **`Server unavailable`** | Cannot reach HTTP/WebSocket signaling URL | Ensure `signaling-server` is running, both devices share the same Wi-Fi/subnet, and firewall allows port `8787` on LAN. |
| **`Host offline`** | Target PC is offline on signaling | Launch **AnyRemote Host** on the Windows PC and ensure Remote Access is enabled. |
| **`Pairing required / Device not trusted`** | Browser or phone lacks active trust link | Complete QR / SAS pairing cleanly on **Pair Device**. |
| **`TURN relay required but unavailable`** | Direct P2P/STUN blocked by symmetric CGNAT / strict firewall, and zero paid TURN relay is active under free hosting | Connect both devices to the same Wi-Fi LAN (`Direct LAN (host)`) or a private encrypted mesh (e.g. Tailscale). |
| **`Cannot load WebCrypto on http://<LAN-IP>`** | Browser requires secure origin (`127.0.0.1` / `localhost` / `https://`) for WebCrypto keys | Serve the Browser Console over `http://127.0.0.1` locally or via HTTPS TLS while pointing API/WS endpoints at your LAN IP. |

---

## 6. Safe Uninstallation

- **Windows:** Open **Installed Apps -> AnyRemote Host -> Uninstall** (or run `unins000.exe` cleanly). Application binaries and shortcuts are removed while `%LocalAppData%\AnyRemote` user identity and trust data remain preserved cleanly unless you delete that folder manually.
- **Android:** Long-press **AnyRemote -> Uninstall** (or `adb uninstall com.anyremote.anyremote_mobile`).
