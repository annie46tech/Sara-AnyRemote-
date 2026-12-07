# Sara (AnyRemote) — Free Binary Distribution Strategy & Platform Comparison (`₹0`)

**Phase:** 13 — Hardware Validation, Free Distribution & Release Readiness  
**Publication Status:** **Staged Locally Only (`0` binaries uploaded or made public during Phase 13)**

---

## 1. Free Distribution Options Matrix (`₹0` Policy)

| Distribution Channel | Cost | File Size & Bandwidth Limits | Account & Repo Visibility Rules | Security & Checksum Integrity | Update Workflow & User UX |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **GitHub Releases** *(Recommended for `.exe` + `.apk`)* | **₹0** | **2 GiB** max per release asset (`1,000` assets/release); **unlimited bandwidth/downloads** under standard fair use | Free GitHub account (public or private repo releases) | Supports immutable release tags (`v0.2.0-rc.2`), attached `SHA256SUMS-0.2.0-rc.2.txt`, and native SHA-256 verification | Direct 1-click CDN links (`github.com/.../releases/download/...`) integrated cleanly with Vercel `/downloads` page. |
| **Direct Git Repository Blobs (`git push`)** | **₹0** | GitHub warns at **50 MiB** and **hard-blocks files >= 100 MiB** | Standard repo storage (`105 MB` APK is **rejected cleanly by Git push**!) | Pollutes clone history forever; terrible UX | **Unsuitable** — never commit compiled installers/APKs into Git (`.gitignore` already enforces this). |
| **Vercel Hobby Edge Hosting** (`website/` & `browser-client/`) | **₹0** | **100 GB/month** bandwidth; **10 GB** deployment output cap; **`4.5 MB`** serverless function body cap | Free Vercel Hobby account (fair-use / non-commercial hobby terms) | Automatic TLS 1.3 + CSP/HSTS headers (verified live `HTTP 200` on `https://sara-anyremote-site.vercel.app`) | Ideal for landing portal, documentation, checksum tables, and linking out to GitHub Release downloads cleanly. |
| **GitHub Pages** | **₹0** | `1 GB` published site soft cap, `100 GB`/month bandwidth soft limit | Public repo (for free plan) | HTTPS enforced | Good backup static mirror for `website/`, not ideal for >100 MB APK downloads. |
| **Direct Out-of-Band Local File Share (LAN / USB / Private Drive)** | **₹0** | Hardware-only | Zero public accounts needed | Supervised local pilot distribution paired directly with `SHA256SUMS-0.2.0-rc.2.txt` | **Recommended today for local-only supervised testing** prior to physical Android validation & public sign-off. |

---

## 2. Recommended Free Distribution Layout (Ready When Approved)

Produced cleanly in gitignored `dist-release/0.2.0-rc.2/` by [Verify-And-Stage-Release.ps1](file:///G:/Anydesk/scripts/Verify-And-Stage-Release.ps1):

1. Attach exact binary assets to the release tag (`v0.2.0-rc.2` ONLY after explicit approval):
   - `AnyRemote-Host-Setup-0.2.0-rc.2.exe` (`56,393,058` bytes)
   - `AnyRemote-Android-0.2.0-rc.2+4.apk` (`105,270,926` bytes)
   - `SHA256SUMS-0.2.0-rc.2.txt`
   - `release-manifest-0.2.0-rc.2.json`
2. Publish release notes highlighting known limitations (**unsigned Windows `.exe`**, **local/LAN P2P only without paid TURN**, **physical Android field test state**).
3. Update `website/src/data/releases.ts` ONLY when explicit public-release approval is granted.
