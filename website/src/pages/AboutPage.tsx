import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Compass, Layers, Terminal } from 'lucide-react';

export const AboutPage: React.FC = () => {
  return (
    <div className="section-shell py-14 lg:py-20">
      <div className="max-w-3xl">
        <span className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
          About AnyRemote
        </span>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          Mobile-First Remote Desktop Engineering
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
          AnyRemote started with a simple goal: combine low-latency hardware video streaming,
          cryptographic device trust, and thumb-friendly mobile controls so accessing your Windows PC
          from a phone feels deliberate instead of cramped.
        </p>
      </div>

      <div className="mt-12 grid gap-6 md:grid-cols-3">
        <div className="surface-card">
          <Compass className="h-5 w-5 text-sky-500" aria-hidden="true" />
          <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
            Honest Engineering Milestones
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Every release milestone is validated directly against native Windows hosts and real
            device telemetry rather than marketing benchmarks.
          </p>
        </div>

        <div className="surface-card">
          <Layers className="h-5 w-5 text-sky-500" aria-hidden="true" />
          <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
            Modular Architecture
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            C# / .NET 10 host services, Flutter mobile clients, shared canonical cryptographic wire
            protocols, and clean WebRTC separation.
          </p>
        </div>

        <div className="surface-card">
          <Terminal className="h-5 w-5 text-sky-500" aria-hidden="true" />
          <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
            Current Roadmap Stage
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Phases 1 &amp; 2 deliver release-packaged installers and this public website before
            bringing online WAN signaling, TURN relays, and TestFlight.
          </p>
        </div>
      </div>

      <div className="surface-card mt-10">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Completed Foundation vs. Upcoming Phases
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Built &amp; Verified in Local Repo
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span>Windows Host H.264 AMF + WebRTC DataChannel &amp; Inno Setup 6 installer</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span>Flutter Android client with release keystore signing &amp; touch HUD</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span>Official AnyRemote platform website (Phase 2)</span>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Upcoming Architecture Phases
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>• Physical Android hardware Wi-Fi latency &amp; touch field test</li>
              <li>• Commercial Authenticode signing &amp; signed CDN artifact hosting</li>
              <li>• Cross-network signaling server &amp; STUN/TURN infrastructure</li>
              <li>• Web browser client &amp; iOS TestFlight client</li>
            </ul>
          </div>
        </div>
        <div className="mt-6">
          <Link
            to="/contact"
            className="text-sm font-semibold text-sky-600 hover:text-sky-500 dark:text-sky-400"
          >
            Questions or engineering feedback? Reach out on the Contact page →
          </Link>
        </div>
      </div>
    </div>
  );
};
