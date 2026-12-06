import React from 'react';
import { ArrowRight, Cpu, Globe, Monitor, Radio, ShieldCheck, Smartphone } from 'lucide-react';

const ENCODER_HIERARCHY = [
  {
    tier: 'Tier 1 — Primary',
    name: 'AMD AMF / NVIDIA NVENC / Intel QSV',
    notes:
      'Hardware MFT H.264 encoders invoked through Windows Media Foundation over Direct3D 11 NV12 surfaces.',
  },
  {
    tier: 'Tier 2 — Fallback',
    name: 'Software H.264 Encoder',
    notes:
      'Automatic CPU fallback if hardware MFT creation fails or when running inside virtualized adapters without dedicated encode blocks.',
  },
];

export const HowItWorksPage: React.FC = () => {
  return (
    <div className="section-shell py-14 lg:py-20">
      <div className="max-w-3xl">
        <span className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
          Architecture
        </span>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          Inside the AnyRemote Streaming &amp; Control Pipeline
        </h1>
        <p className="mt-3 text-slate-600 dark:text-slate-400">
          From Windows desktop framebuffer capture to mobile touch gestures, every stage is isolated
          and typed cleanly.
        </p>
      </div>

      {/* Pipeline Flow */}
      <section className="mt-12">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          End-to-End Media &amp; Input Flow
        </h2>
        <div className="mt-6 grid gap-4 md:grid-cols-4">
          {[
            {
              icon: Monitor,
              title: '1. WGC + D3D11 Capture',
              body: 'Windows Graphics Capture acquires desktop frames cleanly and converts BGRA textures to NV12.',
            },
            {
              icon: Cpu,
              title: '2. Hardware H.264 MFT',
              body: 'Media Foundation encodes real-time Constrained Baseline H.264 Annex-B NAL units with periodic SPS/PPS keyframes.',
            },
            {
              icon: Radio,
              title: '3. WebRTC + DTLS-SRTP',
              body: 'SIPSorcery streams RTP H.264 frames and opens a bidirectional binary SCTP DataChannel for mouse/keyboard commands.',
            },
            {
              icon: Smartphone,
              title: '4. Mobile Decode & Input',
              body: 'Flutter WebRTC renders MediaCodec frames on screen and transmits normalized pointer and key events back to Windows.',
            },
          ].map((stage, idx) => (
            <div key={stage.title} className="surface-card relative flex flex-col">
              <div className="flex items-center justify-between">
                <stage.icon className="h-5 w-5 text-sky-500" aria-hidden="true" />
                {idx < 3 && (
                  <ArrowRight
                    className="hidden h-4 w-4 text-slate-400 md:block"
                    aria-hidden="true"
                  />
                )}
              </div>
              <h3 className="mt-4 text-sm font-semibold text-slate-900 dark:text-white">
                {stage.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {stage.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Hardware Encoder Hierarchy & Network Modes */}
      <section className="mt-14 grid gap-8 lg:grid-cols-2">
        <div className="surface-card">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Hardware Encoder Hierarchy
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            AnyRemote avoids hardcoding a single GPU vendor so desktop hosts remain portable.
          </p>
          <div className="mt-5 space-y-4">
            {ENCODER_HIERARCHY.map((item) => (
              <div
                key={item.tier}
                className="rounded-lg border border-slate-200 p-4 dark:border-slate-800"
              >
                <span className="font-mono text-xs font-semibold text-sky-600 dark:text-sky-400">
                  {item.tier}
                </span>
                <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {item.name}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.notes}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="surface-card">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Connectivity Roadmap: LAN Beta vs. Remote WAN
          </h2>
          <div className="mt-5 space-y-4">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Active Today — Local Wi-Fi / LAN</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                mDNS announcement discovers the Windows host directly on your local subnet and
                performs local signaling and direct ICE host candidate exchange without third-party
                cloud relays.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <Globe className="h-4 w-4 text-sky-500" aria-hidden="true" />
                <span>Planned Phase 3 &amp; 4 — Cross-Network WAN</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Authenticated WebSocket signaling broker plus STUN/TURN (coturn) relays for
                cellular-to-home connections across NAT and symmetric firewalls, keeping end-to-end
                DTLS-SRTP encryption between your devices.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
