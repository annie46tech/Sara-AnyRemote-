import React, { lazy, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Globe, Monitor, Radio, Server, Shield, Smartphone } from 'lucide-react';
import { SceneCanvas } from './three/SceneCanvas';
import { type ConnectivityMode } from './three/ConnectivityNetwork3D';
import { DeviceFallbackView } from './three/DeviceFallbackView';
import { useMotionPreferences } from '../context/MotionContext';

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
  const activeInfo = CONNECTIVITY_MODES.find((m) => m.id === mode) ?? CONNECTIVITY_MODES[0];

  return (
    <section
      id="connectivity-architecture"
      aria-labelledby="connectivity-heading"
      className="section-shell py-20"
    >
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 font-mono text-xs uppercase tracking-wider text-sky-400">
            <span>Adaptive Transport Graph</span>
          </span>
          <h2
            id="connectivity-heading"
            className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl"
          >
            Direct LAN → Direct P2P → TURN Relay Fallback
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            Sara automatically negotiates the lowest-latency route first and reserves Coturn TURN
            relaying strictly as an encrypted fallback when restrictive CGNAT or firewalls block direct
            peer-to-peer connectivity.
          </p>
        </div>

        <div
          className="inline-flex flex-wrap gap-2 rounded-xl border border-slate-800 bg-slate-900/80 p-1.5 backdrop-blur-md"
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
                className={`relative rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  selected ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {selected && (
                  <motion.span
                    layoutId={effectiveReducedMotion ? undefined : 'connectivity-pill'}
                    transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                    className="absolute inset-0 rounded-lg bg-sky-600/90 shadow-lg shadow-sky-500/20"
                  />
                )}
                <span className="relative z-10">{item.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-8 grid items-stretch gap-6 lg:grid-cols-[1.35fr_1fr]">
        {/* Interactive 3D Network Visualization */}
        <div className="relative h-[380px] overflow-hidden rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#060d1f] via-[#08132d] to-[#030712] shadow-2xl">
          <SceneCanvas
            ariaLabel="Interactive 3D topology graph showing Windows Host, Android Client, Browser Client, Signaling Server, STUN, and TURN Relay"
            cameraPosition={[0, 0.1, 5.4]}
            fallback={
              <DeviceFallbackView
                mode="connectivity"
                activeMode={mode}
                reasonLabel={effectiveReducedMotion ? 'Reduced motion active' : 'WebGL compatibility mode'}
              />
            }
          >
            <LazyConnectivityNetwork3D mode={mode} />
          </SceneCanvas>

          {/* Spatial 3D Node Callouts */}
          <div className="pointer-events-none absolute inset-0 hidden p-3.5 sm:block">
            <span className="inline-block rounded-md border border-slate-700/80 bg-slate-950/75 px-2 py-0.5 font-mono text-[10px] text-slate-300 backdrop-blur">
              6 Live Nodes • Mode: {activeInfo.title}
            </span>

            <span className="absolute left-4 top-1/2 -translate-y-1/2 rounded border border-sky-500/35 bg-slate-950/80 px-2 py-0.5 font-mono text-[10px] text-sky-300">
              Windows Host
            </span>
            <span
              className={`absolute left-1/2 top-4 -translate-x-1/2 rounded border px-2 py-0.5 font-mono text-[10px] ${
                mode === 'lan'
                  ? 'border-slate-800 bg-slate-950/70 text-slate-500'
                  : 'border-indigo-400/40 bg-slate-950/85 text-indigo-300'
              }`}
            >
              Signaling Server (WSS)
            </span>
            <span
              className={`absolute left-1/2 top-[44%] -translate-x-1/2 rounded border px-2 py-0.5 font-mono text-[10px] ${
                mode === 'p2p'
                  ? 'border-sky-400/50 bg-slate-950/85 text-sky-300'
                  : 'border-slate-800 bg-slate-950/70 text-slate-500'
              }`}
            >
              STUN
            </span>
            <span
              className={`absolute bottom-4 left-1/2 -translate-x-1/2 rounded border px-2 py-0.5 font-mono text-[10px] ${
                mode === 'turn'
                  ? 'border-amber-400/60 bg-slate-950/90 text-amber-300'
                  : 'border-slate-800 bg-slate-950/70 text-slate-500'
              }`}
            >
              TURN Relay (Fallback)
            </span>
            <span className="absolute right-4 top-1/3 rounded border border-sky-500/35 bg-slate-950/80 px-2 py-0.5 font-mono text-[10px] text-sky-300">
              Android Client
            </span>
            <span className="absolute bottom-1/4 right-4 rounded border border-slate-700 bg-slate-950/80 px-2 py-0.5 font-mono text-[10px] text-slate-300">
              Browser Client
            </span>
          </div>
        </div>

        {/* Mode Detail Panel */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-800/90 bg-slate-900/75 p-6 backdrop-blur-xl">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-sky-400">
                {activeInfo.badge}
              </span>
              <span className="font-mono text-xs text-emerald-400">{activeInfo.latency}</span>
            </div>

            <h3 className="mt-3 text-xl font-bold text-white">{activeInfo.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{activeInfo.summary}</p>

            <div className="mt-5 space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                Active Signal Path
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {activeInfo.routeChain.map((hop, idx) => (
                  <React.Fragment key={hop}>
                    <span className="rounded-md border border-slate-700 bg-slate-950/90 px-2.5 py-1 text-xs font-medium text-slate-200">
                      {hop}
                    </span>
                    {idx < activeInfo.routeChain.length - 1 && (
                      <ArrowRight className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 text-xs text-slate-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <span>{activeInfo.details}</span>
          </div>
        </div>
      </div>

      {/* 6 Architecture Entities Grid */}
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
              className={`rounded-xl border p-3.5 transition-colors ${
                highlighted
                  ? 'border-sky-500/40 bg-slate-900/80 text-white'
                  : 'border-slate-800/70 bg-slate-950/60 text-slate-500'
              }`}
            >
              <Icon className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <div className="mt-2 text-xs font-semibold">{node.name}</div>
              <div className="mt-0.5 text-[11px] leading-snug text-slate-400">{node.role}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
