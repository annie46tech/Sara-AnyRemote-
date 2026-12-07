import React, { lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  ArrowUpRight,
  Cpu,
  Download,
  Fingerprint,
  Globe,
  KeyRound,
  Lock,
  Monitor,
  ShieldCheck,
  Smartphone,
  Terminal,
  UserCheck,
} from 'lucide-react';
import { BrandLogoIcon } from '../components/BrandIcons';
import { SceneCanvas } from '../components/three/SceneCanvas';
import { DeviceFallbackView } from '../components/three/DeviceFallbackView';
import { ConnectivityExplorer } from '../components/ConnectivityExplorer';
import { FeaturesShowcase } from '../components/FeaturesShowcase';
import { DownloadCenterSection } from '../components/DownloadCenterSection';
import { FOUNDER_PROFILE, JASKI_PROJECTS, SARA_FULL_NAME } from '../data/ecosystem';
import { ShowcasePreviewFrame } from '../components/ShowcasePreviewFrame';
import { useMotionPreferences } from '../context/MotionContext';
import { useTheme } from '../context/ThemeContext';

const LazyHeroDevicesScene = lazy(() =>
  import('../components/three/HeroDevicesScene').then((m) => ({ default: m.HeroDevicesScene }))
);

const METRIC_CARDS = [
  { metric: '1–2', suffix: 'ms', title: 'Direct LAN RTT', sub: 'Local Wi-Fi Benchmark', icon: Cpu },
  { metric: '1080', suffix: 'p', title: 'Hardware H.264', sub: 'DXGI + Media Foundation', icon: Monitor },
  { metric: '60', suffix: 'fps', title: 'Target Fluidity', sub: 'Adaptive Bitrate Engine', icon: Globe },
  { metric: '3', suffix: '+', title: 'Native Clients', sub: 'Windows, Android & Web', icon: Smartphone },
];

const MARQUEE_ITEMS = [
  'Hardware H.264 AMF',
  'Ed25519 + HPKE Device Pairing',
  'DTLS-SRTP Encrypted Streams',
  'Direct LAN -> P2P -> TURN Fallback',
  'ReleaseAllInputs Safety Watchdog',
  'Android 16 USB-ADB Verified',
];

const TIMELINE_STEPS = [
  {
    step: 'STAGE 01',
    title: 'Hardware GPU Capture',
    body: 'Windows Graphics Capture acquires live frames via Direct3D 11 and encodes H.264 LowLatencyVBR.',
    icon: Monitor,
  },
  {
    step: 'STAGE 02',
    title: 'Cryptographic QR & SAS Trust',
    body: 'Clients scan HPKE-sealed host keys and verify matching 6-digit Short Authentication Strings.',
    icon: Fingerprint,
  },
  {
    step: 'STAGE 03',
    title: 'Adaptive LAN / P2P / TURN Route',
    body: 'Direct local routes stay preferred while STUN/Coturn bridges CGNAT and restrictive networks seamlessly.',
    icon: KeyRound,
  },
  {
    step: 'STAGE 04',
    title: 'Zero-Stick Teardown Failsafe',
    body: 'Any disconnect, timeout, or focus loss immediately triggers ReleaseAllInputs() across virtual HID state.',
    icon: Lock,
  },
];

const VERIFIED_SHOWCASE = [
  {
    src: '/screenshots/release_conn_desktop.png',
    orientation: 'portrait' as const,
    badge: '1728×1080 · 22 FPS',
    title: 'Live Connection Preview & Session Stats',
    caption:
      'Verified LAN test session (emulator to Windows host): 1728×1080 stream, 22 FPS, 2.0 Mbps, 2 ms RTT, DTLS-SRTP + Ed25519.',
  },
  {
    src: '/screenshots/release_fullscreen_notepad.png',
    orientation: 'landscape' as const,
    badge: 'Fullscreen HUD',
    title: 'Fullscreen Desktop & Telemetry Overlay',
    caption:
      'Landscape remote desktop stream showing live host resolution, FPS, RTT indicator, and floating touch action controls.',
  },
  {
    src: '/screenshots/release_home_paired.png',
    orientation: 'landscape' as const,
    badge: 'Paired Host',
    title: 'Paired PC Discovery & Identity Cards',
    caption: 'Discovered Windows host card showing device ID, pairing badge, and one-tap Connect flow.',
  },
];

const LIVE_TERMINAL_STEPS = [
  '[sara-agent] probing Direct LAN route via mDNS (:47832)...',
  '[crypto] Ed25519 + X25519 HPKE session envelope verified',
  '[stream] Hardware H.264 AMF active · 1080p @ 60 FPS · 1.8 ms RTT',
  '[watchdog] ReleaseAllInputs() & DTLS-SRTP guard armed',
];

const HERO_PARTICLES = [
  { top: '12%', left: '8%', size: 'h-2 w-2', color: 'bg-[#4f6ef7]/45', delay: '0s' },
  { top: '24%', left: '44%', size: 'h-2.5 w-2.5', color: 'bg-[#06b6d4]/45', delay: '-2.5s' },
  { top: '68%', left: '6%', size: 'h-2 w-2', color: 'bg-[#7c3aed]/40', delay: '-5s' },
  { top: '16%', left: '88%', size: 'h-3 w-3', color: 'bg-[#4f6ef7]/35', delay: '-1.5s' },
  { top: '76%', left: '92%', size: 'h-2 w-2', color: 'bg-[#06b6d4]/50', delay: '-4s' },
  { top: '84%', left: '52%', size: 'h-2.5 w-2.5', color: 'bg-emerald-400/45', delay: '-6.5s' },
];

export const HomePage: React.FC = () => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { effectiveReducedMotion } = useMotionPreferences();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [terminalIndex, setTerminalIndex] = useState(0);

  useEffect(() => {
    if (effectiveReducedMotion) return undefined;
    const id = window.setInterval(() => {
      setTerminalIndex((prev) => (prev + 1) % LIVE_TERMINAL_STEPS.length);
    }, 2800);
    return () => window.clearInterval(id);
  }, [effectiveReducedMotion]);

  useEffect(() => {
    if (effectiveReducedMotion || !rootRef.current) return undefined;
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;

    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.from('.hero-stagger', {
        y: 16,
        duration: 0.55,
        stagger: 0.06,
        ease: 'power2.out',
        clearProps: 'transform',
      });

      gsap.utils.toArray<HTMLElement>('.gsap-reveal').forEach((el) => {
        gsap.from(el, {
          y: 16,
          duration: 0.5,
          ease: 'power2.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: el,
            start: 'top 92%',
            once: true,
          },
        });
      });
    }, rootRef);

    return () => ctx.revert();
  }, [effectiveReducedMotion]);

  return (
    <div ref={rootRef}>
      {/* Luxury 3D Dynamic Hero */}
      <section className="sara-bg-grid relative overflow-hidden border-b border-slate-900/[0.06] dark:border-slate-800/70">
        {/* Ambient Moving Particles */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {HERO_PARTICLES.map((p, idx) => (
            <span
              key={idx}
              style={{ top: p.top, left: p.left, animationDelay: p.delay }}
              className={`sara-particle absolute rounded-full blur-[0.5px] ${p.size} ${p.color}`}
            />
          ))}
        </div>

        <div className="section-shell relative flex min-h-[calc(100vh-4.5rem)] flex-col justify-center py-10 lg:py-14">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Editorial Left */}
            <div className="min-w-0 lg:col-span-6">
              <div className="hero-stagger inline-flex max-w-full items-center gap-2 rounded-full border border-[#4f6ef7]/25 bg-white/90 px-3.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-sm backdrop-blur sm:px-4 sm:text-xs dark:border-sky-400/30 dark:bg-slate-900/85 dark:text-sky-300">
                <span className="relative flex h-2 w-2 shrink-0 items-center justify-center" aria-hidden="true">
                  <span className="sara-radar-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                <span className="truncate">SARA · {SARA_FULL_NAME}</span>
                <span aria-hidden="true" className="shrink-0 text-[#4f6ef7]">✦</span>
              </div>

              <h1 className="hero-stagger mt-6 font-serif text-[2.65rem] leading-[1.08] font-normal tracking-tight text-slate-900 sm:text-6xl lg:text-[4.25rem] lg:leading-[1.06] dark:text-white">
                <span className="block italic text-slate-600 dark:text-slate-300">Your PC.</span>
                <span className="sara-grad-text font-semibold">Anywhere. Anytime.</span>
              </h1>

              <p className="hero-stagger mt-4 font-serif text-lg italic text-slate-600 sm:text-xl dark:text-slate-300">
                “Connect to your computer from anywhere with Sara. Experience seamless remote
                desktop access across your devices.”
              </p>

              <p className="hero-stagger mt-4 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
                Powered by <strong className="font-semibold text-slate-900 dark:text-white">SARA</strong> ({SARA_FULL_NAME}),{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">GPU H.264 streaming</strong>,{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">Ed25519 + HPKE pairing</strong>, and
                autonomous <strong className="font-semibold text-slate-900 dark:text-white">Direct LAN → P2P → TURN</strong> recovery.
              </p>

              <div className="hero-stagger mt-8 flex flex-wrap items-center gap-3.5">
                <motion.div whileHover={effectiveReducedMotion ? undefined : { scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                  <Link
                    to="/downloads"
                    className="btn-luxury inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-semibold text-white"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Download Sara</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </motion.div>

                <motion.div whileHover={effectiveReducedMotion ? undefined : { scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                  <a
                    href="#product-features"
                    className="btn-glass inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold text-slate-800 dark:text-white"
                  >
                    <span className="text-[#4f6ef7]" aria-hidden="true">✦</span>
                    <span>Explore Features</span>
                  </a>
                </motion.div>
              </div>

              <div className="hero-stagger mt-7 flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  <strong>0.2.0-rc.2</strong> Verified Builds
                </span>
                <span aria-hidden="true">•</span>
                <span>★ DTLS-SRTP + ReleaseAllInputs Failsafe</span>
              </div>
            </div>

            {/* Right Interactive Dynamic 3D + Orbital HUD Stage */}
            <div className="relative min-w-0 lg:col-span-6">
              {/* Background Concentric Orbital Rings behind card */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-6 hidden items-center justify-center lg:flex"
              >
                <div className="sara-pulse-ring absolute h-[420px] w-[420px] rounded-full border border-[#4f6ef7]/20" />
                <div className="sara-orbit-1 relative h-[470px] w-[470px] rounded-full border border-dashed border-[#4f6ef7]/20">
                  <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-[#4f6ef7] shadow-sm shadow-[#4f6ef7]" />
                </div>
                <div className="sara-orbit-2 absolute h-[530px] w-[530px] rounded-full border border-[#06b6d4]/15">
                  <span className="absolute top-1/2 -right-1.5 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-[#06b6d4]" />
                </div>
              </div>

              <div className="luxury-card relative overflow-hidden p-2.5">
                <div className="sara-canvas-stage relative h-[340px] overflow-hidden rounded-[18px] sm:h-[400px]">
                  {/* Animated beam shimmer along top edge */}
                  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden">
                    <div className="sara-beam-scan h-full w-1/3 bg-gradient-to-r from-transparent via-[#4f6ef7] to-transparent opacity-70" />
                  </div>

                  {/* 3 Floating HUD Metric Cards matching dynamic motion */}
                  <div className="sara-float-1 pointer-events-none absolute top-3 left-3 z-10 rounded-xl border border-slate-900/10 bg-white/90 px-3 py-1.5 shadow-md backdrop-blur dark:border-slate-700/80 dark:bg-slate-900/85">
                    <div className="font-mono text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                      LAN Latency
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-[#4f6ef7] dark:text-sky-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                      <span>1.8 ms RTT</span>
                    </div>
                  </div>

                  <div className="sara-float-2 pointer-events-none absolute bottom-3 left-3 z-10 hidden rounded-xl border border-slate-900/10 bg-white/90 px-3 py-1.5 shadow-md backdrop-blur sm:block dark:border-slate-700/80 dark:bg-slate-900/85">
                    <div className="font-mono text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                      Fast-Path Stream
                    </div>
                    <div className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                      1080p · 60 FPS
                    </div>
                  </div>

                  <div className="sara-float-3 pointer-events-none absolute top-3 right-3 z-10 rounded-xl border border-emerald-500/25 bg-white/90 px-3 py-1.5 shadow-md backdrop-blur dark:border-emerald-500/35 dark:bg-slate-900/85">
                    <div className="font-mono text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                      Crypto Trust
                    </div>
                    <div className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      VERIFIED
                    </div>
                  </div>

                  <SceneCanvas
                    ariaLabel="Interactive 3D scene depicting a metallic Windows workstation and floating Android smartphone exchanging encrypted WebRTC video and control packets"
                    cameraPosition={[0.1, 0.25, 5.4]}
                    fallback={
                      <DeviceFallbackView
                        mode="hero"
                        reasonLabel={
                          effectiveReducedMotion
                            ? 'Reduced motion enabled'
                            : 'High-compatibility preview'
                        }
                      />
                    }
                  >
                    <LazyHeroDevicesScene isDark={isDark} />
                  </SceneCanvas>
                </div>

                {/* Live Cycling Terminal Telemetry Strip */}
                <div className="mt-2.5 flex min-w-0 items-center gap-2 rounded-2xl border border-[#4f6ef7]/15 bg-white/85 px-3.5 py-2 font-mono text-[11px] text-slate-700 dark:border-slate-800 dark:bg-slate-950/85 dark:text-slate-300">
                  <Terminal className="h-3.5 w-3.5 shrink-0 text-[#4f6ef7] dark:text-sky-400" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">&gt; {LIVE_TERMINAL_STEPS[terminalIndex]}</span>
                  <span
                    aria-hidden="true"
                    className="sara-typing-cursor inline-block h-3.5 w-1.5 shrink-0 bg-[#4f6ef7] dark:bg-sky-400"
                  />
                </div>

                {/* 3 Compact Floating Pill Badges matching Reference Hero Card Stack */}
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {[
                    { icon: Monitor, title: 'Windows Host', sub: '0.2.0-rc.2 x64' },
                    { icon: Smartphone, title: 'Android App', sub: 'Android 16 Verified' },
                    { icon: Globe, title: 'Web Console', sub: 'WebRTC Browser' },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.title}
                        className="flex items-center gap-2 rounded-2xl border border-slate-900/[0.06] bg-slate-50/90 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/75"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#4f6ef7]/10 text-[#4f6ef7] dark:text-sky-400">
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-[11px] font-bold text-slate-900 dark:text-white">
                            {item.title}
                          </div>
                          <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                            {item.sub}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Centered Scroll Indicator */}
          <div className="mt-8 hidden justify-center lg:flex">
            <a
              href="#architecture-metrics"
              className="flex flex-col items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400 hover:text-[#4f6ef7]"
            >
              <span className="flex h-7 w-4 items-start justify-center rounded-full border border-slate-300 p-1 dark:border-slate-700">
                <span className="h-1.5 w-1 rounded-full bg-[#4f6ef7]" />
              </span>
              <span>Scroll to Explore</span>
            </a>
          </div>
        </div>
      </section>

      {/* 4-Card Luxury Metrics Grid + Live Telemetry Strip */}
      <section id="architecture-metrics" className="bg-slate-50/80 py-14 dark:bg-slate-950/40">
        <div className="section-shell">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {METRIC_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.title} className="gsap-reveal luxury-card p-6 text-center">
                  <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#4f6ef7]/10 text-[#4f6ef7] dark:text-sky-400">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="mt-4 font-mono text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
                    {card.metric}
                    <span className="ml-0.5 text-[#7c3aed]">{card.suffix}</span>
                  </div>
                  <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                    {card.title}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {card.sub}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Real-Time Telemetry Bar */}
          <div className="luxury-card mt-5 flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <div className="flex items-center gap-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                Verified Telemetry
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                1728×1080 stream, 22 FPS, 2.0 Mbps, 2 ms RTT, DTLS-SRTP + Ed25519
              </span>
            </div>
            <div className="flex flex-wrap gap-2 font-mono text-[11px]">
              {['DXGI Capture', 'Media Foundation', 'SCTP Binary'].map((chip) => (
                <span
                  key={chip}
                  className="rounded-xl border border-slate-900/[0.08] bg-slate-50 px-3 py-1 text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
                >
                  {chip}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Scrolling Marquee Band */}
      <div className="overflow-hidden border-y border-slate-900/[0.07] bg-white py-3.5 dark:border-slate-800 dark:bg-[#030712]">
        <div className="animate-sara-marquee items-center gap-8 text-xs font-medium text-slate-600 dark:text-slate-300">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <span key={`${item}-${idx}`} className="inline-flex shrink-0 items-center gap-8">
              <span>{item}</span>
              <span className="text-[#4f6ef7]" aria-hidden="true">✦</span>
            </span>
          ))}
        </div>
      </div>

      {/* Section 01: Interactive 3D Connectivity Visualization */}
      <ConnectivityExplorer />

      {/* Section 02: 7 Product Features Showcase */}
      <div className="border-t border-slate-900/[0.06] bg-slate-50/70 dark:border-slate-800/70 dark:bg-slate-950/35">
        <FeaturesShowcase />
      </div>

      {/* Section 03: Verified Android & Desktop Telemetry Captures */}
      <section className="section-shell py-16 lg:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <span className="section-tag">03 · Real Device Captures</span>
          <h2 className="mt-4 font-serif text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
            Verified Clients in <span className="sara-grad-text">Real Motion</span>
          </h2>
          <div className="mx-auto my-4 flex max-w-xs items-center gap-3 text-[#4f6ef7]">
            <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#4f6ef7]/40" />
            <span aria-hidden="true" className="text-xs">✦</span>
            <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#4f6ef7]/40" />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Screenshots captured directly from live Windows Host and Android builds.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {VERIFIED_SHOWCASE.map((shot) => (
            <figure key={shot.src} className="gsap-reveal luxury-card flex flex-col overflow-hidden p-4">
              <ShowcasePreviewFrame
                src={shot.src}
                alt={shot.title}
                orientation={shot.orientation}
                badge={shot.badge}
                caption={shot.caption}
              />
              <figcaption className="mt-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{shot.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {shot.caption}
                </p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* Architectural Security & Execution Timeline */}
      <section className="border-y border-slate-900/[0.06] bg-slate-50/70 py-16 lg:py-24 dark:border-slate-800/70 dark:bg-slate-950/35">
        <div className="section-shell">
          <div className="mx-auto max-w-2xl text-center">
            <span className="section-tag">04 · Execution Lifecycle</span>
            <h2 className="mt-4 font-serif text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
              Zero-Trust From <span className="sara-grad-text">First Byte to Teardown</span>
            </h2>
          </div>

          <div className="relative mx-auto mt-12 max-w-4xl space-y-6">
            <div
              aria-hidden="true"
              className="absolute bottom-4 left-6 top-4 hidden w-px bg-gradient-to-b from-[#4f6ef7]/40 via-[#7c3aed]/40 to-transparent md:left-1/2 md:block"
            />
            {TIMELINE_STEPS.map((item, idx) => {
              const Icon = item.icon;
              const isLeft = idx % 2 === 0;
              return (
                <div
                  key={item.step}
                  className={`gsap-reveal flex flex-col md:w-[calc(50%-1.75rem)] ${
                    isLeft ? 'md:mr-auto' : 'md:ml-auto'
                  }`}
                >
                  <div className="luxury-card p-6">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[#4f6ef7]/10 px-3 py-0.5 font-mono text-[10px] font-semibold text-[#4f6ef7] dark:text-sky-300">
                        {item.step}
                      </span>
                      <Icon className="h-4 w-4 text-[#4f6ef7] dark:text-sky-400" aria-hidden="true" />
                    </div>
                    <h3 className="mt-3 font-serif text-xl font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {item.body}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Manifest-Driven Download Center */}
      <DownloadCenterSection compact />

      {/* Section 05: Founder & More by JASKI */}
      <section className="border-t border-slate-900/[0.06] bg-slate-50/70 py-14 dark:border-slate-800/70 dark:bg-slate-950/40">
        <div className="section-shell grid gap-6 lg:grid-cols-12">
          <div className="gsap-reveal luxury-card p-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#4f6ef7]/25 bg-[#4f6ef7]/10 px-3 py-1 text-xs font-semibold text-[#4f6ef7] dark:text-sky-300">
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Founder &amp; Connect</span>
            </div>
            <div className="mt-4 flex items-center gap-4">
              <img
                src={FOUNDER_PROFILE.photoUrl}
                alt={FOUNDER_PROFILE.name}
                className="h-16 w-16 shrink-0 rounded-2xl object-cover object-top shadow-md ring-2 ring-[#4f6ef7]/25 sm:h-20 sm:w-20"
              />
              <div>
                <h2 className="font-serif text-2xl font-semibold text-slate-900 dark:text-white">
                  {FOUNDER_PROFILE.name}
                </h2>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#4f6ef7] dark:text-sky-400">
                  {FOUNDER_PROFILE.role}
                </p>
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {FOUNDER_PROFILE.bio}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {FOUNDER_PROFILE.links.map((item) => {
                const isEmail = item.icon === 'email';
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    target={isEmail ? undefined : '_blank'}
                    rel={isEmail ? undefined : 'noopener noreferrer'}
                    className="btn-glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    <BrandLogoIcon kind={item.icon} className="h-3.5 w-3.5 text-[#4f6ef7] dark:text-sky-400" />
                    <span>{item.label}</span>
                  </a>
                );
              })}
              <a
                href={FOUNDER_PROFILE.githubRepoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <BrandLogoIcon kind="github" className="h-3.5 w-3.5 text-[#4f6ef7] dark:text-sky-400" />
                <span>GitHub Repo</span>
              </a>
            </div>
          </div>

          <div className="gsap-reveal luxury-card p-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#7c3aed]/25 bg-[#7c3aed]/10 px-3 py-1 text-xs font-semibold text-[#7c3aed] dark:text-violet-300">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>More by JASKI</span>
            </div>
            <h2 className="mt-3 font-serif text-2xl font-semibold text-slate-900 dark:text-white">
              Connected Ecosystem &amp; Releases
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {JASKI_PROJECTS.map((proj) => (
                <a
                  key={proj.href}
                  href={proj.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start justify-between gap-2 rounded-2xl border border-slate-900/[0.08] bg-white/85 p-3.5 transition-all hover:border-[#4f6ef7]/40 hover:shadow-sm dark:border-slate-800 dark:bg-slate-950/70 dark:hover:bg-slate-900"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                      <BrandLogoIcon kind={proj.icon} className="h-4 w-4 shrink-0 text-[#4f6ef7] dark:text-sky-400" />
                      <span className="truncate">{proj.label}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      {proj.description}
                    </p>
                  </div>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#4f6ef7]" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
