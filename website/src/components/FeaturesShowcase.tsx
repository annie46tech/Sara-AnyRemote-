import React, { lazy, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  Cpu,
  Fingerprint,
  Keyboard,
  Layers,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { SceneCanvas } from './three/SceneCanvas';
import { type VignetteVariant } from './three/FeatureVignette3D';

const LazyFeatureVignette3D = lazy(() =>
  import('./three/FeatureVignette3D').then((m) => ({ default: m.FeatureVignette3D }))
);

interface FeatureBlock {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  highlights: string[];
  icon: React.ComponentType<{ className?: string }>;
  vignette: VignetteVariant;
  metricBadge: string;
  previewImage?: string;
  previewAlt?: string;
  previewFit?: 'landscape' | 'portrait';
}

const FEATURE_BLOCKS: FeatureBlock[] = [
  {
    id: 'streaming',
    eyebrow: '01 • Hardware Video Engine',
    title: 'Remote Desktop Streaming',
    description:
      'Windows Graphics Capture acquires desktop surfaces directly on the GPU, converts BGRA to NV12 via Direct3D 11, and feeds Media Foundation hardware encoders (AMD AMF, NVIDIA NVENC, Intel QSV, with software fallback).',
    highlights: [
      'Per-Monitor DPI v2 coordinate calibration without soft scaling artifacts.',
      'Adaptive bitrate controller reacts dynamically to RTCP packet loss and RTT.',
      'Verified 1728×1080 real-time delivery over DTLS-SRTP media channels.',
    ],
    icon: Cpu,
    vignette: 'pipeline',
    metricBadge: 'H.264 / HEVC Optional',
    previewImage: '/screenshots/release_fullscreen_notepad.png',
    previewAlt: 'Sara live H.264 remote desktop session stream',
    previewFit: 'landscape',
  },
  {
    id: 'input-control',
    eyebrow: '02 • Zero-Stick Virtual HID',
    title: 'Keyboard and Mouse Control',
    description:
      'Mouse movements stream on an unreliable unordered WebRTC channel (`mouse-move`) to avoid head-of-line stalling, while clicks, wheels, Unicode text, and keyboard events travel reliably over the ordered `control` channel.',
    highlights: [
      'Letterbox-aware coordinate mapping preserves 1:1 accuracy across aspect ratios.',
      'Touch HUD exposes Ctrl, Alt, Shift, Win, Esc, Tab, and Del with sticky toggles.',
      'Built-in `ReleaseAllInputs()` watchdog clears held keys immediately on disconnect or focus loss.',
    ],
    icon: Keyboard,
    vignette: 'pipeline',
    metricBadge: 'Dual WebRTC DataChannels',
    previewImage: '/screenshots/release_conn_desktop.png',
    previewAlt: 'Sara Android mobile session telemetry and stream preset bar',
    previewFit: 'portrait',
  },
  {
    id: 'cross-platform',
    eyebrow: '03 • Unified Protocol WireCodec',
    title: 'Cross-Platform Connectivity',
    description:
      'Windows Host (`C# / .NET 10`), Android Client (`Flutter`), and Browser Console (`React WebRTC`) speak the exact same compact binary protocol and Ed25519 identity format.',
    highlights: [
      'Identical Crockford Base32 device IDs (`PC-…`, `MOB-…`, `WEB-…`) derived from public keys.',
      'Chrome, Edge, and Firefox desktop console verified alongside Android 16 (API 36).',
      'Zero proprietary plugins required in modern WebRTC browsers.',
    ],
    icon: Layers,
    vignette: 'pipeline',
    metricBadge: 'Windows • Android • Web',
  },
  {
    id: 'pairing',
    eyebrow: '04 • Zero-Trust Verification',
    title: 'Secure Device Pairing',
    description:
      'Every PC and client generates a hardware/OS-backed Ed25519 + X25519 identity pair protected by Windows DPAPI and Android Keystore. Pairing credentials never ride in plaintext.',
    highlights: [
      'RFC 9180 HPKE envelope encryption (`X25519 + HKDF-SHA256 + ChaCha20-Poly1305`).',
      'Matching 6-digit Short Authentication String (SAS) confirmation prevents MITM.',
      'Explicit per-session Tray Host approval dialog + one-click peer revocation.',
    ],
    icon: Fingerprint,
    vignette: 'security',
    metricBadge: 'Ed25519 + HPKE + SAS',
  },
  {
    id: 'low-latency',
    eyebrow: '05 • Sub-Frame Glass-to-Glass',
    title: 'Low-Latency Connections',
    description:
      'Sara minimizes buffering between capture, encode, RTP transport, and decode—choosing Direct LAN first, STUN-assisted P2P second, and TURN only when networks require relaying.',
    highlights: [
      'Measured 1–2 ms RTT on local Wi-Fi LAN (`31.5` avg FPS across 31s soak).',
      'Direct-path prioritization avoids wasting bandwidth on cloud hops when local.',
      'Non-blocking keyframe requests (`PLI/FIR`) recover cleanly from transient loss.',
    ],
    icon: Zap,
    vignette: 'diagnostics',
    metricBadge: '~1–2 ms LAN RTT',
  },
  {
    id: 'reconnection',
    eyebrow: '06 • Network Handoff Safety',
    title: 'Automatic Reconnection',
    description:
      'When links hitch or interfaces change, Sara releases every pressed key safely, triggers authenticated `ice_restart` negotiation, and restores streaming cleanly without orphaned sessions.',
    highlights: [
      'Host & client watchdogs cancel stalled offers cleanly after deterministic timeouts.',
      'Unattended stale sessions are swept on missed WebSocket heartbeats.',
      'Explicit user messaging separates host-offline, rejection, and NAT/TURN states.',
    ],
    icon: RefreshCw,
    vignette: 'diagnostics',
    metricBadge: 'ICE Restart + Failsafe',
  },
  {
    id: 'diagnostics',
    eyebrow: '07 • Real-Time Telemetry',
    title: 'Connection Diagnostics',
    description:
      'Operators and end users get instant transparency into active transport path (`Direct LAN`, `P2P STUN`, `TURN Relay`), RTT, video resolution, decoder FPS, bitrate, packet loss, and DTLS fingerprint state.',
    highlights: [
      'Never leaks JWTs, HMAC shared secrets, or private keys in diagnostic summaries.',
      'Separates encoding performance from network jitter cleanly.',
      'Transparent security & cipher indicators (`DTLS-SRTP + Ed25519`).',
    ],
    icon: Activity,
    vignette: 'diagnostics',
    metricBadge: 'Zero-Secret HUD',
  },
];

export const FeaturesShowcase: React.FC = () => {
  const [activeId, setActiveId] = useState<string>('streaming');
  const activeFeature = FEATURE_BLOCKS.find((f) => f.id === activeId) ?? FEATURE_BLOCKS[0];

  return (
    <section
      id="product-features"
      aria-labelledby="features-showcase-heading"
      className="section-shell py-14 lg:py-20"
    >
      <div className="max-w-2xl">
        <span className="font-mono text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
          Architecture &amp; Capabilities
        </span>
        <h2
          id="features-showcase-heading"
          className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white"
        >
          Engineered for Responsiveness, Built Around Explicit Trust
        </h2>
      </div>

      {/* Interactive Feature Selector + Live 3D / Visual Demo */}
      <div className="mt-10 grid gap-6 lg:grid-cols-[0.95fr_1.15fr]">
        <div className="space-y-2" role="list" aria-label="Sara product features">
          {FEATURE_BLOCKS.map((feat) => {
            const Icon = feat.icon;
            const active = feat.id === activeId;
            return (
              <button
                key={feat.id}
                type="button"
                onClick={() => setActiveId(feat.id)}
                className={`gsap-reveal flex w-full items-start gap-3.5 rounded-xl border p-4 text-left transition-all ${
                  active
                    ? 'border-sky-500/60 bg-white shadow-lg shadow-sky-500/10 dark:bg-slate-900/90'
                    : 'border-slate-200/80 bg-white/70 hover:border-slate-300 dark:border-slate-800/80 dark:bg-slate-950/60 dark:hover:border-slate-700 dark:hover:bg-slate-900/50'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                    active
                      ? 'border-sky-400/50 bg-sky-500/15 text-sky-600 dark:text-sky-400'
                      : 'border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-sky-600 dark:text-sky-400">
                      {feat.eyebrow}
                    </span>
                    <span className="rounded border border-slate-200 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:border-slate-700/80 dark:text-slate-300">
                      {feat.metricBadge}
                    </span>
                  </div>
                  <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                    {feat.title}
                  </h3>
                </div>
              </button>
            );
          })}
        </div>

        {/* Visual Showcase Panel */}
        <motion.div
          key={activeFeature.id}
          initial={{ opacity: 0.78, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className="surface-card flex flex-col justify-between p-6"
        >
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="font-mono text-xs uppercase tracking-wider text-sky-600 dark:text-sky-400">
                {activeFeature.eyebrow}
              </span>
              <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-sky-700 dark:text-sky-300">
                {activeFeature.metricBadge}
              </span>
            </div>

            <div className="relative h-64 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
              {activeFeature.previewImage ? (
                <img
                  src={activeFeature.previewImage}
                  alt={activeFeature.previewAlt ?? activeFeature.title}
                  className="h-full w-full object-contain p-1.5"
                  loading="lazy"
                />
              ) : (
                <SceneCanvas
                  ariaLabel={`${activeFeature.title} 3D illustration`}
                  cameraPosition={[0, 0, 3.6]}
                  fallback={
                    <div className="flex h-full items-center justify-center bg-slate-950 text-sky-400">
                      <ShieldCheck className="h-12 w-12" aria-hidden="true" />
                    </div>
                  }
                >
                  <LazyFeatureVignette3D variant={activeFeature.vignette} />
                </SceneCanvas>
              )}
            </div>

            <h3 className="mt-6 text-2xl font-bold text-slate-900 dark:text-white">
              {activeFeature.title}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {activeFeature.description}
            </p>

            <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
              {activeFeature.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 border-t border-slate-200 pt-4 font-mono text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Active Subsystem Telemetry: Verifiable via open-protocol WireCodec &amp; RTCP stats
          </div>
        </motion.div>
      </div>
    </section>
  );
};
