# Sara (AnyRemote) — Known Issues & Beta Boundaries (`0.2.0-rc.1`)

1. **No Live WAN / External-Network Coturn Validation Yet (`Not tested`):** All real-host integration tests ran over loopback/LAN (`127.0.0.1`). Multi-carrier external Wi-Fi ↔ 4G/5G NAT traversal and Coturn UDP/TLS relay bandwidth await approved cloud VPS + Coturn deployment.
2. **Physical Android Handset Untested (`Not tested`):** `adb devices -l` has zero physical phones connected locally; signed APK (`0.2.0-rc.1+3`) requires physical OEM field verification before broad Android pilot invites.
3. **Unsigned Windows Installer (`NotSigned`):** Windows SmartScreen blocks unsigned executables with *"Windows protected your PC"*; restricted pilot testers must verify SHA-256 (`604c1cbed59f8a4fde27ca2792ccff69e7bdbd4d7a7a39de3efbe10d5ddb331a`) prior to launching.
4. **Browser Support Boundary:** Desktop **Chrome**, **Microsoft Edge**, and **Mozilla Firefox** are verified end-to-end against real Windows Host; Playwright Windows **WebKit (`win-cairo`) lacks `RTCPeerConnection`** (displays friendly error banner), and genuine **macOS/iOS Apple Safari** hardware remains untested.
5. **No Audio Streaming Yet:** Video (`H.264`) and remote keyboard/mouse/clipboard sync are active; system audio capture/Opus forwarding is out of scope for `0.2.0-rc.1`.
6. **Legal Draft Status:** `privacy-policy-draft.md` and `terms-of-use-draft.md` remain engineering drafts awaiting counsel finalization prior to public launch.
