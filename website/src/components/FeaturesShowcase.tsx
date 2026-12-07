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
import { ShowcasePreviewFrame } from './ShowcasePreviewFrame';
import { useTheme } from '../context/ThemeContext';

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
  previewOrientation?: 'landscape' | 'portrait';
  previewAlt?: string;
  bannerMetrics?: Array<{ label: string; value: string; tone?: 'emerald' | 'indigo' | 'cyan' }>;
}

const FEATURE_BLOCKS: FeatureBlock[] = [
  {
    id: 'streaming',
    eyebrow: '01 · Hardware Video Engine',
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
    metricBadge: 'H.264 / HEVC',
    previewImage: '/screenshots/release_fullscreen_notepad.png',
    previewOrientation: 'landscape',
    previewAlt: 'Sara live H.264 remote desktop session stream',
  },
  {
    id: 'input-control',
    eyebrow: '02 · Zero-Stick Virtual HID',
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
    metricBadge: 'Dual DataChannels',
    previewImage: '/screenshots/fullscreen_with_hud.png',
    previewOrientation: 'landscape',
    previewAlt: 'Sara floating touch HUD and shortcut bar over landscape remote desktop',
  },
  {
    id: 'cross-platform',
    eyebrow: '03 · Unified Protocol WireCodec',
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
    metricBadge: 'Win · Android · Web',
    bannerMetrics: [
      { label: 'Windows Host', value: '.NET 10 · DXGI', tone: 'indigo' },
      { label: 'Android Client', value: 'Flutter · API 36', tone: 'emerald' },
      { label: 'Browser SPA', value: 'WebRTC H.264', tone: 'cyan' },
    ],
  },
  {
    id: 'pairing',
    eyebrow: '04 · Zero-Trust Verification',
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
    metricBadge: 'Ed25519 + HPKE',
    bannerMetrics: [
      { label: 'Envelope', value: 'RFC 9180 HPKE', tone: 'indigo' },
      { label: 'SAS Match', value: '6-Digit Verify', tone: 'emerald' },
      { label: 'Key Storage', value: 'DPAPI / Keystore', tone: 'cyan' },
    ],
  },
  {
    id: 'low-latency',
    eyebrow: '05 · Sub-Frame Glass-to-Glass',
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
    bannerMetrics: [
      { label: 'LAN RTT', value: '1–2 ms Direct', tone: 'emerald' },
      { label: 'Encode Time', value: '1.9 ms GPU', tone: 'indigo' },
      { label: 'Keyframe', value: 'PLI / FIR Fast', tone: 'cyan' },
    ],
  },
  {
    id: 'reconnection',
    eyebrow: '06 · Network Handoff Safety',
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
    bannerMetrics: [
      { label: 'HID Safety', value: 'ReleaseAllInputs', tone: 'emerald' },
      { label: 'Recovery', value: 'ICE Restart', tone: 'indigo' },
      { label: 'Sweep', value: 'Heartbeat Guard', tone: 'cyan' },
    ],
  },
  {
    id: 'diagnostics',
    eyebrow: '07 · Real-Time Telemetry',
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
    bannerMetrics: [
      { label: 'Route', value: 'LAN / P2P / TURN', tone: 'emerald' },
      { label: 'Stream', value: '1728×1080 · AMF', tone: 'indigo' },
      { label: 'Privacy', value: 'Redacted Logs', tone: 'cyan' },
    ],
  },
];

export const FeaturesShowcase: React.FC = () => {
  const [activeId, setActiveId] = useState<string>('streaming');
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const activeFeature = FEATURE_BLOCKS.find((f) => f.id === activeId) ?? FEATURE_BLOCKS[0];

  return (
    <section
      id="product-features"
      aria-labelledby="features-showcase-heading"
      className="section-shell py-16 lg:py-24"
    >
      {/* Centered Luxury Section Header */}
      <div className="mx-auto max-w-2xl text-center">
        <span className="section-tag">02 · Core Architecture</span>
        <h2
          id="features-showcase-heading"
          className="mt-4 font-serif text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl dark:text-white"
        >
          Precision Control, <span className="sara-grad-text">Zero-Trust Safety</span>
        </h2>
        <div className="mx-auto my-4 flex max-w-xs items-center gap-3 text-[#4f6ef7]">
          <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#4f6ef7]/40" />
          <span aria-hidden="true" className="text-xs">✦</span>
          <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#4f6ef7]/40" />
        </div>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Seven integrated subsystems spanning GPU video capture, dual WebRTC DataChannels, and
          automatic input safety.
        </p>
      </div>

      {/* 50/50 Feature Selector + Mockup Preview Window */}
      <div className="mt-10 grid items-stretch gap-8 lg:grid-cols-[0.95fr_1.15fr]">
        <div className="space-y-2.5" role="list" aria-label="Sara product features">
          {FEATURE_BLOCKS.map((feat) => {
            const Icon = feat.icon;
            const active = feat.id === activeId;
            return (
              <button
                key={feat.id}
                type="button"
                onClick={() => setActiveId(feat.id)}
                className={`flex w-full items-center gap-3.5 rounded-2xl border p-3.5 text-left transition-all ${
                  active
                    ? 'border-[#4f6ef7]/40 bg-white shadow-lg shadow-[#4f6ef7]/10 dark:bg-slate-900/90'
                    : 'border-slate-900/[0.07] bg-white/70 hover:border-[#4f6ef7]/25 hover:bg-white dark:border-slate-800/80 dark:bg-slate-950/60 dark:hover:bg-slate-900/70'
                }`}
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                    active
                      ? 'bg-gradient-to-br from-[#4f6ef7] to-[#7c3aed] text-white shadow-sm'
                      : 'bg-[#4f6ef7]/10 text-[#4f6ef7] dark:bg-slate-900 dark:text-sky-400'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#4f6ef7] dark:text-sky-400">
                      {feat.eyebrow}
                    </span>
                    <span className="rounded-full border border-slate-900/[0.08] bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:border-slate-700/80 dark:bg-slate-800 dark:text-slate-300">
                      {feat.metricBadge}
                    </span>
                  </div>
                  <h3 className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                    {feat.title}
                  </h3>
                </div>
              </button>
            );
          })}
        </div>

        {/* Window-Framed Feature Inspection Card */}
        <motion.div
          key={activeFeature.id}
          initial={{ opacity: 0.8, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className="luxury-card flex flex-col justify-between overflow-hidden p-0"
        >
          {/* App Mockup Top Chrome */}
          <div className="flex items-center justify-between border-b border-slate-900/[0.08] bg-slate-50/90 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/80">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </div>
            <span className="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-300">
              {activeFeature.eyebrow}
            </span>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
              Active
            </span>
          </div>

          <div className="flex flex-1 flex-col justify-between p-6">
            <div>
              {activeFeature.previewImage ? (
                <ShowcasePreviewFrame
                  src={activeFeature.previewImage}
                  alt={activeFeature.previewAlt ?? activeFeature.title}
                  orientation={activeFeature.previewOrientation ?? 'landscape'}
                  badge={activeFeature.metricBadge}
                  caption={activeFeature.description}
                  containerClassName="h-64"
                />
              ) : (
                <div className="sara-canvas-stage relative flex h-64 flex-col justify-between overflow-hidden rounded-2xl p-4">
                  <div className="pointer-events-none absolute inset-0 opacity-90">
                    <SceneCanvas
                      ariaLabel={`${activeFeature.title} 3D illustration`}
                      cameraPosition={[0, 0, 3.6]}
                      fallback={
                        <div className="sara-canvas-stage flex h-full w-full items-center justify-center rounded-2xl text-[#4f6ef7] dark:text-sky-400">
                          <ShieldCheck className="h-12 w-12" aria-hidden="true" />
                        </div>
                      }
                    >
                      <LazyFeatureVignette3D variant={activeFeature.vignette} isDark={isDark} />
                    </SceneCanvas>
                  </div>

                  <div className="relative z-10 flex items-center justify-between">
                    <span className="rounded-full border border-[#4f6ef7]/25 bg-white/90 px-2.5 py-1 font-mono text-[10px] font-bold text-[#4f6ef7] shadow-sm backdrop-blur dark:border-sky-400/30 dark:bg-slate-900/90 dark:text-sky-300">
                      {activeFeature.eyebrow}
                    </span>
                    <span className="rounded-full border border-emerald-500/25 bg-white/90 px-2.5 py-1 font-mono text-[10px] font-semibold text-emerald-700 shadow-sm backdrop-blur dark:bg-slate-900/90 dark:text-emerald-300">
                      {activeFeature.metricBadge}
                    </span>
                  </div>

                  {activeFeature.bannerMetrics && (
                    <div className="relative z-10 grid grid-cols-3 gap-2">
                      {activeFeature.bannerMetrics.map((m) => (
                        <div
                          key={m.label}
                          className="rounded-xl border border-slate-900/10 bg-white/90 px-2.5 py-2 shadow-sm backdrop-blur dark:border-slate-700/80 dark:bg-slate-900/90"
                        >
                          <div className="font-mono text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                            {m.label}
                          </div>
                          <div className="mt-0.5 truncate font-mono text-[11px] font-bold text-slate-900 dark:text-white">
                            {m.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <h3 className="mt-6 font-serif text-2xl font-semibold text-slate-900 dark:text-white">
                {activeFeature.title}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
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

            <div className="mt-6 border-t border-slate-900/[0.08] pt-4 font-mono text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
              Verified via shared binary WireCodec &amp; real-time RTCP telemetry
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
