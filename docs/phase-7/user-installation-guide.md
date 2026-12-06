# Sara (AnyRemote) — Private Beta User Installation & Quick-Start Guide

---

## 1. What Sara Is

Sara (AnyRemote) lets you view and control your Windows 10/11 computer from your Android phone or a supported desktop web browser (Google Chrome, Microsoft Edge, or Mozilla Firefox). Your screen is streamed using hardware-accelerated H.264 video over WebRTC, protected with device-to-device pairing and encryption.

---

## 2. Installing on Windows (Host PC)

1. Download the beta Windows installer (`AnyRemote-Host-Setup-0.2.0-rc.1.exe`) only from the private beta link shared with you, and verify its SHA-256 checksum using PowerShell:
   ```powershell
   Get-FileHash .\AnyRemote-Host-Setup-0.2.0-rc.1.exe -Algorithm SHA256
   ```
2. **Important Beta Notice:** Because `0.2.0-rc.1` is an unsigned release candidate, Windows SmartScreen may show *"Windows protected your PC"*. Only proceed (**More info -> Run anyway**) if your SHA-256 checksum matches the private beta manifest.
3. Follow the installer wizard and launch **AnyRemote Host** from the Start Menu.
4. When Windows Firewall asks to allow network access on your **Private** Wi-Fi/home network, select **Allow**.

---

## 3. Installing on Android (or Accessing via Web Browser)

- **Android App:** Download the beta `.apk`, verify its SHA-256 checksum, allow installation from trusted source if sideloading, and open **AnyRemote**.
- **Web Browser Console:** Open the provided Sara Web Console URL in **Google Chrome**, **Microsoft Edge**, or **Mozilla Firefox** (desktop Chromium/Firefox supported; Windows WebKit browsers lacking WebRTC are not supported). Sign up or log in with your email and password (`10+` characters).

---

## 4. Pairing Your Devices & Checking the 6-Digit SAS Code

1. On your Windows PC, open the **AnyRemote** system tray icon and choose **Pair Device / Show QR**.
2. **Android:** Scan the QR code (or choose your discovered PC and enter the 6-digit manual code).  
   **Browser Console:** Go to **Pair Device**, paste the pairing link/QR URI, and click **Verify Ed25519 Host Signature**.
3. **Compare the 6-digit SAS code** shown on BOTH screens (for example `165784`). Confirm they match identically before tapping/clicking **Approve**. This protects against man-in-the-middle impersonation.

---

## 5. Starting & Ending a Remote Desktop Session Safely

- **Start Session:** Select your paired Windows PC on the Dashboard / Home screen and choose **Connect**. Your desktop appears once encrypted DTLS-SRTP media and DataChannel auth finish (`~1–4s`).
- **End Session Safely:** Always click **Disconnect** in the toolbar (or press Back/Disconnect in Android) when finished. Closing or refreshing the tab automatically releases any held modifier keys (`Ctrl`, `Alt`, `Shift`, `Win`) and terminates control on the Windows PC.
- **Emergency Lost-Device Lockout:** If a paired phone or laptop is lost, click **Revoke** next to that device in **Dashboard / Settings** or remove it from the Windows tray immediately.

---

## 6. Troubleshooting Common Issues

| Symptom | Fix |
| --- | --- |
| PC not visible on Android Wi-Fi scan | Ensure phone & PC are on the same private Wi-Fi network without guest/AP client isolation; set Windows network profile to **Private**. |
| Black video or `RTCPeerConnection` missing error | Use desktop **Chrome**, **Edge**, or **Firefox**. Enable hardware video decoding and ensure VPNs/firewalls do not block UDP WebRTC ports. |
| Sticky Ctrl/Shift key after alt-tab | Click inside the remote desktop window or tap **Keys -> Disconnect**; Sara automatically sends `ReleaseAllInputs` whenever the window loses focus. |

---

## 7. Security, Privacy & Known Limits

- Your desktop video and mouse/keyboard inputs stay encrypted end-to-end between your paired devices (`DTLS-SRTP`); the signaling coordinator only relays encrypted connection negotiation (`HPKE`) and never sees your screen or passwords.
- **Current Beta Limits:** System audio streaming is not included yet in `0.2.0-rc.1`; physical Android Wi-Fi and cellular TURN relays are still undergoing private beta validation; Windows installer lacks commercial Authenticode signing (`NotSigned`).
