import React, { lazy, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Globe, Monitor, Radio, Server, Shield, Smartphone } from 'lucide-react';
import { SceneCanvas } from './three/SceneCanvas';
import { type ConnectivityMode } from './three/ConnectivityNetwork3D';
import { DeviceFallbackView } from './three/DeviceFallbackView';
import { useMotionPreferences } from '../context/MotionContext';
import { useTheme } from '../context/ThemeContext';

const LazyConnectivityNetwork3D = lazy(() =>
  import('./three/ConnectivityNetwork3D').then((m) => ({ default: m.ConnectivityNetwork3D }))
);

interface ModeInfo {
  id: ConnectivityMode;
  badge: string;
  title: string;
  latency: string;
  summary: string;
  routeChain: string[];
  details: string;
}

const CONNECTIVITY_MODES: ModeInfo[] = [
  {
    id: 'lan',
    badge: 'Priority 1',
    title: 'Direct LAN',
    latency: '1–3 ms RTT',
    summary:
      'When your Windows Host and Android or Browser client share the same local Wi-Fi/Ethernet subnet, Sara connects directly over private IP without external media relays.',
    routeChain: ['Windows Host', 'Local mDNS / LAN Socket', 'Direct Host UDP (DTLS-SRTP)', 'Android / Browser Client'],
    details:
      'Zero external cloud dependency for media frames; hardware H.264 streams stay confined inside your router.',
  },
  {
    id: 'p2p',
    badge: 'Priority 2',
    title: 'Direct P2P (STUN)',
    latency: '15–45 ms RTT',
    summary:
      'Across separate broadband routers, Signaling exchanges Ed25519/HPKE-sealed offers while STUN discovers external reflexive mappings (`srflx`) for direct UDP punch-through.',
    routeChain: ['Windows Host', 'Signaling Server (WSS)', 'STUN Reflexive Lookup', 'Direct P2P DTLS-SRTP'],
    details:
      'Encrypted end-to-end media flows straight between peers once ICE hole-punching succeeds across NAT.',
  },
  {
    id: 'turn',
    badge: 'Priority 3 (Fallback)',
    title: 'TURN Relay',
    latency: '35–90 ms RTT',
    summary:
      'Fallback path used only when direct LAN or P2P NAT traversal fails (such as symmetric 4G/5G CGNAT or strict corporate firewalls blocking direct UDP).',
    routeChain: ['Windows Host', 'Signaling Server (HMAC-SHA1 TTL)', 'Coturn Relay (UDP / TLS)', 'Android / Browser Client'],
    details:
      'Time-limited Coturn credentials prevent open-relay abuse; end-to-end DTLS-SRTP keeps desktop pixels unreadable to the relay.',
  },
];

const NODES = [
  { name: 'Windows Host', role: 'DXGI + Media Foundation H.264', icon: Monitor },
  { name: 'Android Client', role: 'Flutter WebRTC + Touch HUD', icon: Smartphone },
  { name: 'Browser Client', role: 'Chrome / Edge / Firefox SPA', icon: Globe },
  { name: 'Signaling Server', role: 'WSS Auth & Session Broker', icon: Server },
  { name: 'STUN', role: 'Public Reflexive NAT Mapping', icon: Radio },
  { name: 'TURN Relay', role: 'Coturn Fallback Under CGNAT', icon: Shield },
];

export const ConnectivityExplorer: React.FC = () => {
  const [mode, setMode] = useState<ConnectivityMode>('lan');
  const { effectiveReducedMotion } = useMotionPreferences();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const activeInfo = CONNECTIVITY_MODES.find((m) => m.id === mode) ?? CONNECTIVITY_MODES[0];

  return (
    <section
      id="connectivity-architecture"
      aria-labelledby="connectivity-heading"
      className="section-shell py-16 lg:py-24"
    >
      {/* Centered Luxury Header */}
      <div className="mx-auto max-w-2xl text-center">
        <span className="section-tag">01 · Adaptive Transport Graph</span>
        <h2
          id="connectivity-heading"
          className="mt-4 font-serif text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl dark:text-white"
        >
          Direct LAN to <span className="sara-grad-text">TURN Relay Fallback</span>
        </h2>
        <div className="mx-auto my-4 flex max-w-xs items-center gap-3 text-[#4f6ef7]">
          <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#4f6ef7]/40" />
          <span aria-hidden="true" className="text-xs">✦</span>
          <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#4f6ef7]/40" />
        </div>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Direct LAN → Direct P2P → TURN Relay. Sara negotiates the lowest-latency direct path
          first and uses Coturn TURN strictly as an encrypted fallback when NAT traversal fails.
        </p>

        {/* Centered Pill Switcher */}
        <div
          className="mt-6 inline-flex flex-wrap justify-center gap-1.5 rounded-full border border-slate-900/[0.08] bg-white/90 p-1.5 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/80"
          role="tablist"
          aria-label="Connectivity path modes"
        >
          {CONNECTIVITY_MODES.map((item) => {
            const selected = item.id === mode;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setMode(item.id)}
                className={`relative whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                  selected
                    ? 'text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {selected && (
                  <motion.span
                    layoutId={effectiveReducedMotion ? undefined : 'connectivity-pill'}
                    transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                    className="btn-luxury absolute inset-0 rounded-full"
                  />
                )}
                <span className="relative z-10">{item.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 50/50 Luxury Mockup Window + Explanation Split */}
      <div className="mt-10 grid items-stretch gap-8 lg:grid-cols-[1.3fr_1fr]">
        {/* Window Chrome Hosting Interactive 3D Topology */}
        <div className="luxury-card flex flex-col overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-slate-900/[0.08] bg-slate-50/90 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/80">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </div>
            <span className="rounded-full border border-slate-900/[0.07] bg-white px-3 py-0.5 font-mono text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              sara://network/{mode}
            </span>
            <span className="rounded-full bg-[#4f6ef7]/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#4f6ef7] dark:text-sky-300">
              {activeInfo.latency}
            </span>
          </div>

          <div className="sara-canvas-stage relative h-[360px]">
            <SceneCanvas
              ariaLabel="Interactive 3D topology graph showing Windows Host, Android Client, Browser Client, Signaling Server, STUN, and TURN Relay"
              cameraPosition={[0, 0.08, 5.45]}
              fallback={
                <DeviceFallbackView
                  mode="connectivity"
                  activeMode={mode}
                  reasonLabel={
                    effectiveReducedMotion ? 'Reduced motion active' : 'WebGL compatibility mode'
                  }
                />
              }
            >
              <LazyConnectivityNetwork3D mode={mode} isDark={isDark} />
            </SceneCanvas>
          </div>
        </div>

        {/* Mode Detail Glass Panel */}
        <div className="luxury-card flex flex-col justify-between p-7">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full border border-[#4f6ef7]/25 bg-[#4f6ef7]/10 px-3 py-0.5 font-mono text-[11px] font-semibold text-[#4f6ef7] dark:text-sky-300">
                {activeInfo.badge}
              </span>
              <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                {activeInfo.latency}
              </span>
            </div>

            <h3 className="mt-4 font-serif text-2xl font-semibold text-slate-900 dark:text-white">
              {activeInfo.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {activeInfo.summary}
            </p>

            <div className="mt-6 space-y-2.5">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Active Signal Path
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {activeInfo.routeChain.map((hop, idx) => (
                  <React.Fragment key={hop}>
                    <span className="rounded-xl border border-slate-900/[0.08] bg-slate-50 px-3 py-1 text-xs font-medium text-slate-800 dark:border-slate-800 dark:bg-slate-950/90 dark:text-slate-200">
                      {hop}
                    </span>
                    {idx < activeInfo.routeChain.length - 1 && (
                      <ArrowRight className="h-3.5 w-3.5 text-[#4f6ef7]" aria-hidden="true" />
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>{activeInfo.details}</span>
          </div>
        </div>
      </div>

      {/* 6 Architecture Entities Pill Cards */}
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        {NODES.map((node) => {
          const Icon = node.icon;
          const highlighted =
            (mode === 'lan' && (node.name === 'Windows Host' || node.name.includes('Client'))) ||
            (mode === 'p2p' && node.name !== 'TURN Relay') ||
            mode === 'turn';
          return (
            <div
              key={node.name}
              className={`rounded-2xl border p-3.5 transition-all ${
                highlighted
                  ? 'border-[#4f6ef7]/35 bg-white text-slate-900 shadow-sm dark:bg-slate-900/80 dark:text-white'
                  : 'border-slate-900/[0.06] bg-slate-50/70 text-slate-400 dark:border-slate-800/70 dark:bg-slate-950/60 dark:text-slate-500'
              }`}
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#4f6ef7]/10 text-[#4f6ef7] dark:text-sky-400">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="mt-2.5 text-xs font-semibold">{node.name}</div>
              <div className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                {node.role}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
