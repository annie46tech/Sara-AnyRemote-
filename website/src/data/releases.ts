export type ReleaseArtifactStatus = 'ready' | 'coming_soon';

export interface ReleaseArtifact {
  id: 'windows-host' | 'android-client' | 'ios-client';
  name: string;
  platformLabel: string;
  fileType: string;
  version: string;
  releaseDate: string;
  fileSize: string;
  sha256: string;
  signingState: string;
  status: ReleaseArtifactStatus;
  statusReason: string;
  downloadUrl: string | null;
  minRequirements: string[];
  installSteps: string[];
  changelog: string[];
}

const windowsEnvUrl = (import.meta.env.VITE_WINDOWS_DOWNLOAD_URL as string | undefined)?.trim() || '';
const androidEnvUrl = (import.meta.env.VITE_ANDROID_DOWNLOAD_URL as string | undefined)?.trim() || '';

export const RELEASE_ARTIFACTS: ReleaseArtifact[] = [
  {
    id: 'windows-host',
    name: 'AnyRemote Windows Host',
    platformLabel: 'Windows 10 / 11 (x64)',
    fileType: '.exe (Inno Setup 6 Self-Contained)',
    version: '0.2.0-rc.1',
    releaseDate: '2026-12-07',
    fileSize: '53.8 MB (56,414,306 bytes)',
    sha256: '604c1cbed59f8a4fde27ca2792ccff69e7bdbd4d7a7a39de3efbe10d5ddb331a',
    signingState: 'Unsigned local RC installer (Authenticode certificate pending)',
    status: windowsEnvUrl ? 'ready' : 'coming_soon',
    statusReason: windowsEnvUrl
      ? 'Signed Windows Host installer available for download.'
      : 'Local self-contained installer built and install/uninstall verified; public download opens once Authenticode commercial code signing is applied.',
    downloadUrl: windowsEnvUrl || null,
    minRequirements: [
      'Windows 10 Version 2004 (Build 19041) or Windows 11 (64-bit)',
      'DirectX 11 compatible GPU (AMD AMF, NVIDIA NVENC, Intel QSV, or software fallback)',
      'Local Wi-Fi / LAN network for Phase 1 LAN mode',
    ],
    installSteps: [
      'Verify the installer SHA-256 digest with PowerShell Get-FileHash before running.',
      'Run AnyRemote-Host-Setup-0.2.0-rc.1.exe and complete the per-user setup wizard.',
      'Launch AnyRemote from the Start Menu and approve Windows Firewall private LAN access when prompted.',
      'Open the tray menu to reveal the QR pairing dialog for your mobile device.',
    ],
    changelog: [
      'Packaged self-contained win-x64 runtime into Inno Setup 6 installer with clean uninstaller.',
      'Fixed Per-Monitor DPI v2 coordinate enumeration in DXGI monitor capture.',
      'Maintained hardware-accelerated H.264 Media Foundation pipeline (AMD AMF verified) + ReleaseAllInputs failsafe.',
    ],
  },
  {
    id: 'android-client',
    name: 'AnyRemote Android Client',
    platformLabel: 'Android 7.0+ (API 24+)',
    fileType: '.apk (Signed Release APK)',
    version: '0.2.0-rc.1+3',
    releaseDate: '2026-12-07',
    fileSize: '100.4 MB (105,270,926 bytes)',
    sha256: '3e6a849b9535d70bc26a3aa118195c76a306c29132e8e612e7b92815c15d82dd',
    signingState: 'Signed with release upload keystore (RSA-2048); physical-phone verification pending',
    status: androidEnvUrl ? 'ready' : 'coming_soon',
    statusReason: androidEnvUrl
      ? 'Verified Android APK ready for download.'
      : 'Release APK signed and emulator-verified; public download opens after physical-device Wi-Fi field verification and CDN hosting.',
    downloadUrl: androidEnvUrl || null,
    minRequirements: [
      'Android 7.0 (API 24) or newer; Android 11+ recommended for hardware H.264 Low Latency',
      'Hardware H.264 MediaCodec decoder',
      'Same LAN/Wi-Fi subnet as the Windows Host for current local beta release',
    ],
    installSteps: [
      'Verify the APK SHA-256 digest against the release manifest.',
      'Allow installation from trusted source on your Android device if sideloading outside Play Store.',
      'Launch AnyRemote, tap Pair PC, and scan the QR code displayed by the Windows Host tray app.',
    ],
    changelog: [
      'Configured externalized release keystore signing in Gradle without repository secrets.',
      'Bumped release candidate version to 0.2.0-rc.1+3 verified with release keystore.',
      'Retains LAN mDNS discovery, Ed25519/HPKE QR pairing, touch-to-mouse gestures, and quick shortcut HUD.',
    ],
  },
  {
    id: 'ios-client',
    name: 'AnyRemote iOS Client',
    platformLabel: 'iOS / iPadOS 15+',
    fileType: 'TestFlight / App Store',
    version: 'Planned',
    releaseDate: 'Planned',
    fileSize: '—',
    sha256: 'Pending iOS build phase',
    signingState: 'Planned for upcoming TestFlight milestone',
    status: 'coming_soon',
    statusReason:
      'iOS TestFlight distribution is planned alongside the upcoming remote relay and mobile polish milestone.',
    downloadUrl: null,
    minRequirements: [
      'iPhone or iPad running iOS / iPadOS 15.0 or newer',
      'Apple TestFlight app for beta testing once opened',
    ],
    installSteps: [
      'Register for the iOS waitlist on the Beta Testing page.',
      'Watch for TestFlight invite distribution after Windows & Android public beta stabilization.',
    ],
    changelog: [
      'Architecture designed around shared WebRTC & binary input protocol for iOS VideoToolbox compatibility.',
    ],
  },
];
