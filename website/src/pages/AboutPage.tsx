import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  CheckCircle2,
  Compass,
  Globe,
  Layers,
  Terminal,
  UserCheck,
} from 'lucide-react';
import { BrandLogoIcon } from '../components/BrandIcons';
import { FOUNDER_PROFILE, JASKI_PROJECTS, SARA_FULL_NAME } from '../data/ecosystem';

export const AboutPage: React.FC = () => {
  return (
    <div className="section-shell py-14 lg:py-20">
      <div className="max-w-3xl">
        <span className="section-tag">About SARA · {SARA_FULL_NAME}</span>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
          Mobile-First Remote Desktop Engineering
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
          <strong>SARA</strong> ({SARA_FULL_NAME}) &amp; AnyRemote were created by{' '}
          <strong>{FOUNDER_PROFILE.name}</strong> under JASKI with a focused goal: pair autonomous
          desktop intelligence and low-latency GPU video streaming with cryptographic device trust
          so controlling your Windows PC from anywhere feels seamless.
        </p>
      </div>

      {/* Founder & More by JASKI Showcase */}
      <div className="mt-10 grid gap-6 lg:grid-cols-12">
        <div className="luxury-card p-7 lg:col-span-6">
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
          <div className="mt-5 flex flex-wrap gap-2.5">
            {FOUNDER_PROFILE.links.map((item) => {
              const isEmail = item.icon === 'email';
              return (
                <a
                  key={item.href}
                  href={item.href}
                  target={isEmail ? undefined : '_blank'}
                  rel={isEmail ? undefined : 'noopener noreferrer'}
                  className="btn-glass inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200"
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
              className="btn-luxury inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white"
            >
              <BrandLogoIcon kind="github" className="h-3.5 w-3.5" />
              <span>GitHub Repository</span>
            </a>
          </div>
        </div>

        <div className="luxury-card p-7 lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#7c3aed]/25 bg-[#7c3aed]/10 px-3 py-1 text-xs font-semibold text-[#7c3aed] dark:text-violet-300">
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            <span>More by JASKI</span>
          </div>
          <h2 className="mt-4 font-serif text-2xl font-semibold text-slate-900 dark:text-white">
            Explore the JASKI Product Ecosystem
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {JASKI_PROJECTS.map((proj) => (
              <a
                key={proj.href}
                href={proj.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group rounded-2xl border border-slate-900/[0.08] bg-slate-50/75 p-4 transition-all hover:border-[#4f6ef7]/40 hover:bg-white dark:border-slate-800 dark:bg-slate-950/65 dark:hover:bg-slate-900/90"
              >
                <div className="flex items-center justify-between">
                  <BrandLogoIcon kind={proj.icon} className="h-5 w-5 text-[#4f6ef7] dark:text-sky-400" />
                  <ArrowUpRight
                    className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#4f6ef7]"
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-2.5 text-sm font-bold text-slate-900 dark:text-white">
                  {proj.label}
                </div>
                <div className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {proj.description}
                </div>
              </a>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-10 grid gap-6 md:grid-cols-3">
        <div className="surface-card p-6">
          <Compass className="h-5 w-5 text-[#4f6ef7]" aria-hidden="true" />
          <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
            Honest Engineering Milestones
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Every release milestone is validated directly against native Windows hosts and real
            device telemetry rather than marketing benchmarks.
          </p>
        </div>

        <div className="surface-card p-6">
          <Layers className="h-5 w-5 text-[#4f6ef7]" aria-hidden="true" />
          <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
            Modular Architecture
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            C# / .NET 10 host services, Flutter mobile clients, shared canonical cryptographic wire
            protocols, and clean WebRTC separation.
          </p>
        </div>

        <div className="surface-card p-6">
          <Terminal className="h-5 w-5 text-[#4f6ef7]" aria-hidden="true" />
          <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
            Current Release Stage
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Release Candidate 0.2.0-rc.2 delivers verified Windows Host and Android installers
            hosted directly on GitHub Releases.
          </p>
        </div>
      </div>

      <div className="surface-card mt-10 p-6">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Built Foundation &amp; Upcoming Milestones
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Built &amp; Verified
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
                <span>Official SARA (AnyRemote) interactive platform website</span>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Upcoming Architecture Phases
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>• Physical Android hardware Wi-Fi latency &amp; touch field test</li>
              <li>• Commercial Authenticode signing &amp; hosted cloud signaling</li>
              <li>• Cross-network signaling server &amp; STUN/TURN infrastructure</li>
              <li>• Web browser client &amp; iOS TestFlight client</li>
            </ul>
          </div>
        </div>
        <div className="mt-6">
          <Link
            to="/contact"
            className="text-sm font-semibold text-[#4f6ef7] hover:text-[#3b5bdb] dark:text-sky-400"
          >
            Questions or engineering feedback? Reach out on the Contact page →
          </Link>
        </div>
      </div>
    </div>
  );
};
