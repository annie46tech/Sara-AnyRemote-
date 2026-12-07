import React from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { Cpu, Fingerprint, ShieldAlert, Touchpad } from 'lucide-react';
import { ShowcasePreviewFrame } from '../components/ShowcasePreviewFrame';

const TAB_SECTIONS = [
  {
    value: 'video',
    label: 'Video & Capture',
    icon: Cpu,
    heading: 'Hardware-Accelerated Desktop Capture & H.264 Pipeline',
    summary:
      'Built on Windows Graphics Capture (WGC), Direct3D 11 BGRA-to-NV12 GPU conversion, and Media Foundation hardware MFT encoders.',
    bullets: [
      'Per-Monitor DPI v2 aware coordinate enumeration matching physical display geometry.',
      'Encoder priority path: AMD AMF (hardware verified), NVIDIA NVENC, Intel Quick Sync, and automatic software fallback.',
      'WebRTC RTP packetization via SIPSorcery Windows host feeding Flutter WebRTC hardware MediaCodec on Android.',
      'Stream metrics HUD tracking resolution, decoder FPS, host FPS, bitrate, packet loss, and RTT.',
    ],
    screenshot: '/screenshots/release_conn_desktop.png',
    screenshotAlt: 'AnyRemote Connection Preview displaying live stream stats HUD',
  },
  {
    value: 'input',
    label: 'Touch & Input',
    icon: Touchpad,
    heading: 'Mobile-First Pointer, Scroll, and Shortcut Controls',
    summary:
      'Translates touchscreen gestures cleanly onto letterboxed desktop frames so small-screen control remains accurate.',
    bullets: [
      'Letterbox-aware TouchCoordinateMapper accounting for pinch-zoom and pan offsets.',
      'Dedicated L-Click, R-Click, drag, and mouse wheel controls without fighting mobile OS gestures.',
      'Fullscreen HUD dock exposing Ctrl, Alt, Shift, Win, Esc, Tab, and Del with sticky modifier support.',
      'Compact binary DataChannel wire codec shared between C# host and Dart client.',
    ],
    screenshot: '/screenshots/release_fullscreen_notepad.png',
    screenshotAlt: 'AnyRemote Fullscreen HUD with live telemetry and remote controls',
  },
  {
    value: 'identity',
    label: 'Discovery & Pairing',
    icon: Fingerprint,
    heading: 'Instant LAN Discovery & Cryptographic Device Trust',
    summary:
      'No manual IP entry required on the same Wi-Fi network, backed by asymmetric keys.',
    bullets: [
      'Automatic local mDNS announcement & discovery between Windows Host and Android Client.',
      'QR code pairing payload sealed with HPKE (X25519 + HKDF-SHA256 + ChaCha20-Poly1305).',
      'Ed25519 device identity persistence across app restarts with Short Authentication String verification.',
      'Clean paired PC list view showing connection state and fingerprint status.',
    ],
    screenshot: '/screenshots/release_home_paired.png',
    screenshotAlt: 'AnyRemote Home Screen showing paired Windows PC card',
  },
  {
    value: 'safety',
    label: 'Safety & Reliability',
    icon: ShieldAlert,
    heading: 'Predictable Input Failsafes & Diagnostics',
    summary:
      'Engineered so remote sessions never leave your Windows host stuck with phantom modifier keys.',
    bullets: [
      'Automatic ReleaseAllInputs() trigger clears every held virtual key and mouse button on disconnect or timeout.',
      'Structured host tray diagnostics for capture, encoder selection, ICE state, and DataChannel health.',
      'Clean Windows installer (Inno Setup 6) with per-user install option and full uninstaller.',
      'Dark & Light theme parity across both mobile client and official platform website.',
    ],
    screenshot: '/screenshots/release_home.png',
    screenshotAlt: 'AnyRemote Android Home screen showing clean device state',
  },
];

export const FeaturesPage: React.FC = () => {
  return (
    <div className="section-shell py-14 lg:py-20">
      <div className="max-w-2xl">
        <span className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
          Capabilities
        </span>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          Features Built for Real-World Remote Control
        </h1>
        <p className="mt-3 text-slate-600 dark:text-slate-400">
          Inspect each subsystem implemented across the Windows Host and Android Mobile Client.
        </p>
      </div>

      <Tabs.Root defaultValue="video" className="mt-10">
        <Tabs.List
          aria-label="Feature categories"
          className="flex flex-wrap gap-2 border-b border-slate-200 pb-4 dark:border-slate-800"
        >
          {TAB_SECTIONS.map((tab) => (
            <Tabs.Trigger
              key={tab.value}
              value={tab.value}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors data-[state=active]:border-sky-500 data-[state=active]:bg-sky-500/10 data-[state=active]:text-sky-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:data-[state=active]:text-sky-400"
            >
              <tab.icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        {TAB_SECTIONS.map((tab) => (
          <Tabs.Content key={tab.value} value={tab.value} className="mt-8 outline-none">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{tab.heading}</h2>
                <p className="mt-3 text-slate-600 dark:text-slate-300">{tab.summary}</p>
                <ul className="mt-6 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                  {tab.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lg:col-span-6">
                <div className="surface-card overflow-hidden p-3">
                  <ShowcasePreviewFrame
                    src={tab.screenshot}
                    alt={tab.screenshotAlt}
                    orientation={
                      tab.screenshot.includes('release_home.png') ||
                      tab.screenshot.includes('release_conn_desktop.png')
                        ? 'portrait'
                        : 'landscape'
                    }
                    badge={tab.label}
                    caption={tab.summary}
                    containerClassName="h-72 sm:h-80"
                  />
                </div>
              </div>
            </div>
          </Tabs.Content>
        ))}
      </Tabs.Root>
    </div>
  );
};
