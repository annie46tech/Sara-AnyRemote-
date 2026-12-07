export type ReleaseArtifactStatus = 'ready' | 'coming_soon';
export type ReleaseChannel = 'beta' | 'rc' | 'stable';

export interface ReleaseChannelMeta {
  label: string;
  description: string;
}

export interface ReleaseArtifact {
  id: 'windows-host' | 'android-client' | 'browser-client' | 'ios-client' | string;
  channel?: ReleaseChannel;
  name: string;
  platformLabel: string;
  architecture?: string;
  fileType: string;
  version: string;
  versionCode?: number;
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

export interface ReleaseManifest {
  product: string;
  manifestVersion: number;
  defaultChannel: ReleaseChannel;
  githubReleasesBaseUrl?: string;
  generatedAtUtc: string;
  channels: Record<ReleaseChannel, ReleaseChannelMeta>;
  artifacts: ReleaseArtifact[];
}

const DEFAULT_WINDOWS_DOWNLOAD_URL =
  'https://github.com/annie46tech/Sara-AnyRemote-/releases/download/v0.2.0-rc.2/AnyRemote-Host-Setup-0.2.0-rc.2.exe';
const DEFAULT_ANDROID_DOWNLOAD_URL =
  'https://github.com/annie46tech/Sara-AnyRemote-/releases/download/v0.2.0-rc.2/AnyRemote-Android-0.2.0-rc.2.4.apk';

const windowsEnvUrl =
  (import.meta.env.VITE_WINDOWS_DOWNLOAD_URL as string | undefined)?.trim() ||
  DEFAULT_WINDOWS_DOWNLOAD_URL;
const androidEnvUrl =
  (import.meta.env.VITE_ANDROID_DOWNLOAD_URL as string | undefined)?.trim() ||
  DEFAULT_ANDROID_DOWNLOAD_URL;

export const RELEASE_ARTIFACTS: ReleaseArtifact[] = [
  {
    id: 'windows-host',
    channel: 'rc',
    name: 'AnyRemote Windows Host',
    platformLabel: 'Windows 10 / 11 (x64)',
    architecture: 'win-x64',
    fileType: '.exe (Inno Setup 6 Self-Contained)',
    version: '0.2.0-rc.2',
    releaseDate: '2026-12-07',
    fileSize: '53.9 MB (56,479,351 bytes)',
    sha256: '2a2f68649ee83ae2eaa351969338e4ea2436b57b33590ab15b8ccdcf051016f5',
    signingState:
      'Unsigned preview installer (Windows SmartScreen may prompt — verify SHA-256 before running)',
    status: windowsEnvUrl ? 'ready' : 'coming_soon',
    statusReason: windowsEnvUrl
      ? 'Ready for download via GitHub Releases (v0.2.0-rc.2). Verify the SHA-256 digest before installing.'
      : 'Local self-contained installer built and install/uninstall verified; public download opens once Authenticode commercial code signing is applied.',
    downloadUrl: windowsEnvUrl || null,
    minRequirements: [
      'Windows 10 Version 2004 (Build 19041) or Windows 11 (64-bit)',
      'DirectX 11 compatible GPU (AMD AMF, NVIDIA NVENC, Intel QSV, or software fallback)',
      'Local Wi-Fi / LAN network for Phase 1 LAN mode',
    ],
    installSteps: [
      'Verify the installer SHA-256 digest with PowerShell Get-FileHash before running.',
      'Run AnyRemote-Host-Setup-0.2.0-rc.2.exe and complete the per-user setup wizard.',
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
    channel: 'rc',
    name: 'AnyRemote Android Client',
    platformLabel: 'Android 7.0+ (API 24+)',
    architecture: 'arm64-v8a / armeabi-v7a / x86_64',
    fileType: '.apk (Signed Release APK)',
    version: '0.2.0-rc.2+4',
    versionCode: 4,
    releaseDate: '2026-12-07',
    fileSize: '100.4 MB (105,270,926 bytes)',
    sha256: 'b813f2e86560d1c84fd0edd76f2cb8b51f97497e95b2ea4e2ba959232d59c4c4',
    signingState: 'Signed Release APK (APK v2 RSA-2048)',
    status: androidEnvUrl ? 'ready' : 'coming_soon',
    statusReason: androidEnvUrl
      ? 'Ready for download via GitHub Releases (v0.2.0-rc.2). Verify the SHA-256 digest before sideloading.'
      : 'Release APK signed and verified on physical Android 16 hardware (USB-ADB pairing, DTLS-SRTP & lifecycle); public download awaits Wi-Fi LAN video sign-off.',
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
      'Bumped release candidate version to 0.2.0-rc.2+4 verified with APK v2 release keystore and physical SM-A166P smoke tests.',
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
