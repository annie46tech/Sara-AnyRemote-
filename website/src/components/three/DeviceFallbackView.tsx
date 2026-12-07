import React from 'react';
import { Monitor, ShieldCheck, Smartphone, Wifi } from 'lucide-react';

export interface DeviceFallbackViewProps {
  mode?: 'hero' | 'connectivity';
  activeMode?: 'lan' | 'p2p' | 'turn';
  reasonLabel?: string;
}

export const DeviceFallbackView: React.FC<DeviceFallbackViewProps> = ({
  mode = 'hero',
  activeMode = 'lan',
  reasonLabel,
}) => {
  if (mode === 'connectivity') {
    const steps =
      activeMode === 'lan'
        ? ['Windows Host', 'Direct LAN Socket', 'Android / Browser Client']
        : activeMode === 'p2p'
          ? ['Windows Host', 'Signaling + STUN', 'Direct P2P DTLS-SRTP', 'Client']
          : ['Windows Host', 'Signaling Server', 'Coturn Fallback Relay', 'Client'];

    return (
      <div
        data-testid="webgl-fallback-connectivity"
        className="sara-canvas-stage flex h-full w-full flex-col justify-center rounded-2xl p-6 text-slate-800 dark:text-slate-200"
      >
        <div className="mb-4 flex items-center justify-between text-xs text-[#4f6ef7] dark:text-sky-400">
          <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-wider">
            <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{activeMode.toUpperCase()} Topology Preview</span>
          </span>
          {reasonLabel && <span className="text-[11px] text-slate-500 dark:text-slate-400">{reasonLabel}</span>}
        </div>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {steps.map((node, index) => (
            <div
              key={node}
              className="flex flex-col justify-between rounded-xl border border-[#4f6ef7]/20 bg-white/85 p-3.5 shadow-sm dark:border-sky-500/30 dark:bg-slate-900/75"
            >
              <span className="font-mono text-[10px] text-[#4f6ef7] dark:text-sky-400">HOP 0{index + 1}</span>
              <span className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{node}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="webgl-fallback-hero"
      className="sara-canvas-stage relative flex h-full min-h-[340px] w-full flex-col justify-between overflow-hidden rounded-2xl p-5 shadow-lg"
    >
      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5 font-mono text-[#4f6ef7] dark:text-sky-400">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>DTLS-SRTP • Ed25519</span>
        </span>
        {reasonLabel && (
          <span className="rounded-full border border-slate-900/10 bg-white/80 px-2.5 py-0.5 text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-300">
            {reasonLabel}
          </span>
        )}
      </div>

      <div className="relative my-4 grid items-center gap-4 sm:grid-cols-[1.5fr_0.9fr]">
        <div className="overflow-hidden rounded-xl border border-slate-900/10 bg-white/90 p-2 shadow-md dark:border-slate-600/70 dark:bg-slate-900/90">
          <div className="mb-1 flex items-center justify-between px-2 py-0.5 text-[10px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Monitor className="h-3 w-3 text-[#4f6ef7] dark:text-sky-400" aria-hidden="true" />
              Windows Host Stream
            </span>
            <span className="font-mono text-emerald-600 dark:text-emerald-400">1080p • AMF H.264</span>
          </div>
          <img
            src="/screenshots/release_fullscreen_notepad.png"
            alt="Sara Windows desktop session preview"
            className="h-44 w-full rounded-lg object-contain"
            loading="lazy"
          />
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#4f6ef7]/25 bg-white/90 p-2 shadow-md dark:border-sky-400/40 dark:bg-slate-900/90">
          <div className="mb-1 flex items-center justify-between px-2 py-0.5 text-[10px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Smartphone className="h-3 w-3 text-[#4f6ef7] dark:text-sky-400" aria-hidden="true" />
              Android Client
            </span>
            <span className="font-mono text-[#4f6ef7] dark:text-sky-400">Live Stats</span>
          </div>
          <img
            src="/screenshots/release_conn_desktop.png"
            alt="Sara Android connection stats preview"
            className="h-44 w-full rounded-lg object-contain"
            loading="lazy"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/[0.08] pt-3 text-[11px] text-slate-500 dark:border-slate-800/90 dark:text-slate-400">
        <span>Direct LAN → Direct P2P → TURN Relay Fallback</span>
        <span className="font-mono text-[#4f6ef7] dark:text-sky-400">2D / High-Compatibility View</span>
      </div>
    </div>
  );
};
