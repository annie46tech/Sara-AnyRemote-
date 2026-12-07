import React, { lazy, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, Download, KeyRound, Lock, Monitor, ShieldCheck, Smartphone } from 'lucide-react';
import { SceneCanvas } from '../components/three/SceneCanvas';
import { DeviceFallbackView } from '../components/three/DeviceFallbackView';
import { ConnectivityExplorer } from '../components/ConnectivityExplorer';
import { FeaturesShowcase } from '../components/FeaturesShowcase';
import { DownloadCenterSection } from '../components/DownloadCenterSection';
import { useMotionPreferences } from '../context/MotionContext';

const LazyHeroDevicesScene = lazy(() =>
  import('../components/three/HeroDevicesScene').then((m) => ({ default: m.HeroDevicesScene }))
);

const SUPPORTED_PLATFORMS = [
  {
    name: 'Windows 10 / 11 Host',
    badge: '0.2.0-rc.2 Built',
    status:
      'Inno Setup 6 x64 installer verified locally; Authenticode commercial signing pending prior to public CDN release.',
  },
  {
    name: 'Android Mobile Client',
    badge: '0.2.0-rc.2+4 Signed',
    status:
      'Flutter WebRTC client signed (versionCode 4); physical Android 16 (SM-A166P) USB-ADB verified, live Wi-Fi LAN video check next.',
  },
  {
    name: 'Web Browser Client',
    badge: 'Chrome / Edge / Firefox',
    status:
      'Verified desktop WebRTC console using DTLS-SRTP media, DataChannel input, and memory-only tokens.',
  },
  {
    name: 'iOS / iPadOS Client',
    badge: 'Planned',
    status: 'Targeted for post-Android public beta via Apple TestFlight and VideoToolbox H.264 decode.',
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
    src: '/screenshots/release_fullscreen_notepad.png',
    title: 'Fullscreen Desktop & Telemetry Overlay',
    caption:
      'Landscape remote desktop stream showing live host resolution, FPS, RTT indicator, and floating touch action controls.',
  },
  {
    src: '/screenshots/release_home_paired.png',
    title: 'Paired PC Discovery & Identity Cards',
    caption: 'Discovered Windows host card showing device ID, pairing badge, and one-tap Connect flow.',
  },
];

export const HomePage: React.FC = () => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { effectiveReducedMotion } = useMotionPreferences();

  useEffect(() => {
    if (effectiveReducedMotion || !rootRef.current) return undefined;
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;

    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.from('.hero-stagger', {
        y: 12,
        opacity: 0.45,
        duration: 0.4,
        stagger: 0.05,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });

      gsap.utils.toArray<HTMLElement>('.gsap-reveal').forEach((el) => {
        gsap.from(el, {
          y: 14,
          duration: 0.45,
          ease: 'power2.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: el,
            start: 'top 94%',
            once: true,
          },
        });
      });
    }, rootRef);

    return () => ctx.revert();
  }, [effectiveReducedMotion]);

  return (
    <div ref={rootRef} className="sara-stage-bg text-slate-900 dark:text-slate-100">
      {/* Cinematic 3D Hero */}
      <section className="relative overflow-hidden border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="section-shell grid min-h-[calc(100vh-4rem)] items-center gap-10 py-12 lg:grid-cols-12 lg:py-16">
          <div className="relative z-10 lg:col-span-6">
            <div className="hero-stagger inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3.5 py-1 text-xs font-medium text-sky-700 backdrop-blur dark:border-sky-400/30 dark:text-sky-300">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>Sara (AnyRemote) • Release Candidate 0.2.0-rc.2</span>
            </div>

            <h1 className="hero-stagger mt-6 bg-gradient-to-r from-slate-950 via-slate-800 to-sky-700 bg-clip-text text-4xl font-extrabold tracking-tight text-transparent sm:text-5xl lg:text-6xl dark:from-white dark:via-slate-100 dark:to-sky-300">
              Your PC. Anywhere. Anytime.
            </h1>

            <p className="hero-stagger mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
              Connect to your computer from anywhere with Sara. Experience seamless remote desktop
              access across your devices.
            </p>

            <div className="hero-stagger mt-8 flex flex-wrap items-center gap-3.5">
              <motion.div whileHover={effectiveReducedMotion ? undefined : { scale: 1.03 }} whileTap={{ scale: 0.98 }}>
                <Link
                  to="/downloads"
                  className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/25 transition-colors hover:bg-sky-500 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download Sara</span>
                </Link>
              </motion.div>

              <motion.div whileHover={effectiveReducedMotion ? undefined : { scale: 1.03 }} whileTap={{ scale: 0.98 }}>
                <a
                  href="#product-features"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white/85 px-6 py-3.5 text-sm font-semibold text-slate-900 backdrop-blur transition-colors hover:border-sky-500/50 hover:bg-white dark:border-slate-700 dark:bg-slate-900/75 dark:text-white dark:hover:bg-slate-800"
                >
                  <span>Explore Features</span>
                  <ArrowRight className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                </a>
              </motion.div>
            </div>

            {/* Floating Glass Metrics Strip */}
            <div className="hero-stagger mt-10 grid grid-cols-3 gap-3">
              {[
                { label: 'Media Transport', value: 'DTLS-SRTP' },
                { label: 'GPU Capture', value: 'DXGI + AMF' },
                { label: 'Device Identity', value: 'Ed25519 + HPKE' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-slate-200/90 bg-white/85 p-3 shadow-sm backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/65"
                >
                  <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {stat.label}
                  </div>
                  <div className="mt-1 font-mono text-xs font-semibold text-sky-700 dark:text-sky-300">
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Interactive 3D PC + Smartphone Floating Stage */}
          <div className="relative z-10 lg:col-span-6">
            <div className="relative h-[380px] overflow-hidden rounded-3xl border border-slate-800/70 bg-gradient-to-b from-[#071226]/95 to-[#030712] shadow-2xl shadow-sky-950/35 sm:h-[440px]">
              <SceneCanvas
                ariaLabel="Interactive 3D scene depicting a metallic Windows workstation and floating Android smartphone exchanging encrypted WebRTC video and control packets"
                cameraPosition={[0.1, 0.25, 5.4]}
                fallback={
                  <DeviceFallbackView
                    mode="hero"
                    reasonLabel={
                      effectiveReducedMotion ? 'Reduced motion enabled' : 'High-compatibility preview'
                    }
                  />
                }
              >
                <LazyHeroDevicesScene />
              </SceneCanvas>
            </div>
            <div className="mt-3 flex items-center justify-between px-1 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-mono">
                Interactive Depth • Windows Host ↔ Android Client
              </span>
              <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-emerald-700 dark:text-emerald-300">
                WebRTC + H.264 Live
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 3D Connectivity Visualization */}
      <ConnectivityExplorer />

      {/* 7 Product Feature Sections */}
      <FeaturesShowcase />

      {/* Real Build Screenshots */}
      <section className="section-shell border-y border-slate-200/80 py-14 lg:py-20 dark:border-slate-800/80">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
              Verified Captures
            </span>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Real Android Client Telemetry &amp; Controls
            </h2>
          </div>
          <Link
            to="/how-it-works"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-600 hover:text-sky-500 dark:text-sky-400 dark:hover:text-sky-300"
          >
            <span>Explore streaming pipeline</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {VERIFIED_SHOWCASE.map((shot) => (
            <figure
              key={shot.src}
              className="gsap-reveal surface-card flex flex-col overflow-hidden p-4"
            >
              <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950 p-1">
                <img
                  src={shot.src}
                  alt={shot.title}
                  className="h-52 w-full rounded object-contain"
                  loading="lazy"
                />
              </div>
              <figcaption className="mt-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{shot.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {shot.caption}
                </p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* Security & Platform Support Summary */}
      <section className="section-shell py-14 lg:py-20">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
              Zero-Trust Architecture
            </span>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Cryptographic Ownership at Every Step
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Your devices remain yours. Pairing happens through offline-verifiable keys, tray
              approval stays mandatory, and host inputs release immediately on teardown.
            </p>
            <div className="mt-6 space-y-3 text-sm text-slate-700 dark:text-slate-300">
              <div className="flex items-start gap-2.5">
                <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <span>Ed25519 + X25519 keys protected by Windows DPAPI &amp; Android Keystore</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <span>Mandatory 6-digit SAS verification + explicit session confirmation dialog</span>
              </div>
            </div>
            <Link
              to="/security"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-sky-600 hover:text-sky-500 dark:text-sky-400 dark:hover:text-sky-300"
            >
              <span>Read the Security Whitepaper</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
            {SUPPORTED_PLATFORMS.map((plat) => (
              <div key={plat.name} className="gsap-reveal surface-card p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    {plat.name.includes('Windows') ? (
                      <Monitor className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                    ) : (
                      <Smartphone className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                    )}
                    <span>{plat.name}</span>
                  </div>
                  <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-sky-700 dark:text-sky-300">
                    {plat.badge}
                  </span>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {plat.status}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Manifest-Driven Download Center */}
      <DownloadCenterSection compact />
    </div>
  );
};
