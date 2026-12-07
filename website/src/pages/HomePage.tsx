import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Cpu,
  Download,
  Fingerprint,
  Gamepad2,
  KeyRound,
  Lock,
  Monitor,
  ShieldAlert,
  Smartphone,
  Wifi,
} from 'lucide-react';

const KEY_FEATURES = [
  {
    icon: Cpu,
    title: 'Hardware H.264 Pipeline',
    description:
      'Windows Graphics Capture + Direct3D 11 feeding Media Foundation encoders (AMD AMF verified, NVIDIA NVENC, Intel QSV, and software fallback).',
  },
  {
    icon: Wifi,
    title: 'Low-Latency WebRTC Streaming',
    description:
      'Peer-to-peer RTP video over DTLS-SRTP paired with an ordered binary DataChannel for responsive pointer and keyboard events.',
  },
  {
    icon: Fingerprint,
    title: 'Cryptographic QR Pairing',
    description:
      'Each host and mobile device owns an Ed25519 identity keypair and exchanges credentials through HPKE (X25519 + HKDF-SHA256).',
  },
  {
    icon: Gamepad2,
    title: 'Ergonomic Touch & HUD',
    description:
      'Zoom/pan letterboxing awareness, trackpad-like drag, L-click/R-click actions, mouse wheel, and quick Ctrl/Alt/Shift/Win/Esc/Tab/Del keys.',
  },
  {
    icon: ShieldAlert,
    title: 'Input Release Failsafe',
    description:
      'Automatic ReleaseAllInputs clears every held key and mouse button immediately upon disconnect or session teardown.',
  },
  {
    icon: Lock,
    title: 'Explicit Authorization',
    description:
      'Unpaired devices cannot view frames or inject input. Host authorization stays transparent inside the Windows system tray.',
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Install & Start Windows Host',
    detail:
      'Launch the AnyRemote Tray App on Windows 10/11. The host creates a local Ed25519 identity and advertises on your LAN via mDNS.',
  },
  {
    step: '02',
    title: 'Pair with QR Code & SAS Check',
    detail:
      'Open AnyRemote on Android, scan the host pairing QR code, and confirm trust using cryptographic fingerprint matching.',
  },
  {
    step: '03',
    title: 'Stream & Control in Real Time',
    detail:
      'WebRTC negotiates DTLS-SRTP media and input channels so you can inspect your live Windows desktop and control mouse, scroll, and keyboard.',
  },
];

const SUPPORTED_PLATFORMS = [
  {
    name: 'Windows 10 / 11 Host',
    badge: 'Phase 1 Beta Built',
    status: 'Inno Setup 6 x64 installer verified locally; pending Authenticode commercial signing for public CDN release.',
  },
  {
    name: 'Android Mobile Client',
    badge: 'Release APK Signed',
    status: 'Flutter WebRTC client signed (0.2.0-rc.2+4); physical Android 16 pairing, DTLS-SRTP & lifecycle verified via USB-ADB; Wi-Fi LAN video check next.',
  },
  {
    name: 'iOS / iPadOS Client',
    badge: 'Planned',
    status: 'Targeted for post-Android public beta via Apple TestFlight and VideoToolbox H.264 decode.',
  },
  {
    name: 'Web Browser Client',
    badge: 'Architecture Planned',
    status: 'Scoped in Phase 5 architecture specification using standard browser RTCPeerConnection + Canvas/Video.',
  },
];

const VERIFIED_SHOWCASE = [
  {
    src: '/screenshots/release_conn_desktop.png',
    title: 'Live Connection Preview & Session Stats',
    caption:
      'Verified LAN test session (emulator to Windows host): 1728×1080 stream, 22 FPS, 2.0 Mbps, 2 ms RTT, DTLS-SRTP + Ed25519.',
  },
  {
    src: '/screenshots/fullscreen_with_hud.png',
    title: 'Fullscreen Desktop & Ergonomic Shortcut HUD',
    caption:
      'Landscape remote desktop view with floating shortcut bar (Ctrl, Alt, Shift, Win, Esc, Tab, Del, L-Click, R-Click).',
  },
  {
    src: '/screenshots/release_home_paired.png',
    title: 'Paired PC Discovery & Identity Cards',
    caption:
      'Discovered Windows host card showing device ID, pairing badge, and one-tap Connect flow.',
  },
];

export const HomePage: React.FC = () => {
  return (
    <div>
      {/* Hero */}
      <section className="border-b border-slate-200/80 bg-white dark:border-slate-800/80 dark:bg-slate-950">
        <div className="section-shell grid items-center gap-12 py-16 lg:grid-cols-12 lg:py-24">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-700 dark:text-sky-300">
              <span>Phase 1 &amp; 2 Pre-Launch Beta</span>
              <span aria-hidden="true">•</span>
              <span>WebRTC + H.264 Hardware Capture</span>
            </div>

            <h1 className="mt-6 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
              Your Desktop. Anywhere. Under Your Control.
            </h1>

            <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-600 dark:text-slate-300">
              AnyRemote lets you view and control your Windows PC directly from your phone with
              hardware-accelerated H.264 WebRTC streaming, responsive touch input, and cryptographic
              device verification.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/downloads"
                className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-sky-500"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>View Release Downloads</span>
              </Link>
              <Link
                to="/beta"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
              >
                <span>Join Beta Program</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              Currently in local LAN beta verification. Wide-area internet relay (Phase 3/4) and
              signed public CDN builds are tracked on the Downloads &amp; Roadmap pages.
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 p-2 shadow-lg dark:border-slate-800">
              <img
                src="/screenshots/fullscreen_with_hud.png"
                alt="AnyRemote Android fullscreen remote desktop view displaying Windows desktop and touch shortcut bar"
                className="w-full rounded-xl object-cover"
              />
            </div>
            <p className="mt-2.5 text-center text-xs text-slate-500 dark:text-slate-400">
              Real capture from AnyRemote Android Client streaming a live Windows 11 desktop over LAN WebRTC.
            </p>
          </div>
        </div>
      </section>

      {/* Key Features */}
      <section className="section-shell py-16 lg:py-20">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Engineered for Mobile-to-PC Responsiveness
          </h2>
          <p className="mt-3 text-slate-600 dark:text-slate-400">
            Designed around native Windows capture and mobile ergonomics rather than repurposed web
            screen sharing.
          </p>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {KEY_FEATURES.map((feat) => (
            <div key={feat.title} className="surface-card">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
                <feat.icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
                {feat.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {feat.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Verified Showcase Screenshots */}
      <section className="border-y border-slate-200/80 bg-slate-100/50 py-16 dark:border-slate-800/80 dark:bg-slate-900/30">
        <div className="section-shell">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                Verified Build Screenshots
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Captured directly from Milestone 2 LAN verification builds without mockups or edited overlays.
              </p>
            </div>
            <Link
              to="/features"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-600 hover:text-sky-500 dark:text-sky-400"
            >
              <span>Explore all features</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {VERIFIED_SHOWCASE.map((shot) => (
              <figure key={shot.src} className="surface-card flex flex-col p-4">
                <div className="aspect-[16/10] overflow-hidden rounded-lg border border-slate-200 bg-slate-950 dark:border-slate-800">
                  <img
                    src={shot.src}
                    alt={shot.title}
                    className="h-full w-full object-contain"
                  />
                </div>
                <figcaption className="mt-4">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {shot.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {shot.caption}
                  </p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works Preview */}
      <section className="section-shell py-16 lg:py-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              How It Works
            </h2>
            <p className="mt-2 text-slate-600 dark:text-slate-400">
              Three steps from installer to real-time control.
            </p>
          </div>
          <Link
            to="/how-it-works"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-600 hover:text-sky-500 dark:text-sky-400"
          >
            <span>Read architecture walkthrough</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {HOW_IT_WORKS_STEPS.map((item) => (
            <div key={item.step} className="surface-card">
              <span className="font-mono text-xs font-semibold text-sky-600 dark:text-sky-400">
                STEP {item.step}
              </span>
              <h3 className="mt-2 text-base font-semibold text-slate-900 dark:text-white">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Supported Platforms & Security Overview */}
      <section className="border-t border-slate-200/80 bg-slate-100/50 py-16 dark:border-slate-800/80 dark:bg-slate-900/30">
        <div className="section-shell grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Supported Platforms
            </h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {SUPPORTED_PLATFORMS.map((platform) => (
                <div key={platform.name} className="surface-card p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                      {platform.name.includes('Windows') ? (
                        <Monitor className="h-4 w-4 text-sky-500" aria-hidden="true" />
                      ) : (
                        <Smartphone className="h-4 w-4 text-sky-500" aria-hidden="true" />
                      )}
                      {platform.name}
                    </span>
                  </div>
                  <span className="mt-2 inline-block rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {platform.badge}
                  </span>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {platform.status}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="surface-card flex flex-col justify-between lg:col-span-5">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>Security Architecture</span>
              </div>
              <h3 className="mt-3 text-xl font-bold text-slate-900 dark:text-white">
                End-to-End Encrypted Sessions
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                <li>• DTLS-SRTP transport encryption verified by SDP fingerprints</li>
                <li>• Ed25519 device identity keys + HPKE X25519 QR key exchange</li>
                <li>• Automatic ReleaseAllInputs failsafe on socket disconnect</li>
                <li>• No unauthenticated access or background screen scraping</li>
              </ul>
            </div>
            <div className="mt-6">
              <Link
                to="/security"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-600 hover:text-sky-500 dark:text-sky-400"
              >
                <span>Inspect Security &amp; Privacy Details</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTAs */}
      <section className="section-shell py-16">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-10 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl">
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                Follow the Public Beta Rollout
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Review installer checksums on Downloads, explore technical documentation, or register
                interest for the upcoming public beta wave.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/downloads"
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800"
              >
                Downloads Center
              </Link>
              <Link
                to="/beta"
                className="rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-500"
              >
                Join Beta Testing
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
