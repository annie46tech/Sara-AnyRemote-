import React from 'react';
import { Link } from 'react-router-dom';
import {
  AppWindow,
  ArrowUpRight,
  Globe,
  Mail,
  MonitorSmartphone,
} from 'lucide-react';
import { FOUNDER_PROFILE, JASKI_PROJECTS, SARA_FULL_NAME } from '../data/ecosystem';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-slate-900/[0.08] bg-white/90 pt-14 pb-8 backdrop-blur-md dark:border-slate-800 dark:bg-[#030712]">
      <div className="section-shell">
        <div className="grid items-start gap-10 md:grid-cols-12">
          {/* Left Brand */}
          <div className="md:col-span-5">
            <Link to="/" className="inline-flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#4f6ef7]/35 bg-[#4f6ef7]/10 text-[#4f6ef7] dark:text-sky-400">
                <MonitorSmartphone className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="leading-tight">
                <span className="block text-base font-bold text-slate-900 dark:text-white">
                  SARA <span className="text-[#4f6ef7] dark:text-sky-400">AnyRemote</span>
                </span>
                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {SARA_FULL_NAME}
                </span>
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {SARA_FULL_NAME} &amp; ultra-low-latency hardware-accelerated remote desktop platform
              across Windows, Android, and WebRTC browsers.
            </p>
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Link to="/features" className="hover:text-[#4f6ef7]">Features</Link>
              <Link to="/downloads" className="hover:text-[#4f6ef7]">Downloads</Link>
              <Link to="/how-it-works" className="hover:text-[#4f6ef7]">Pipeline</Link>
              <Link to="/docs" className="hover:text-[#4f6ef7]">Docs</Link>
              <Link to="/beta" className="hover:text-[#4f6ef7]">Beta</Link>
              <Link to="/contact" className="hover:text-[#4f6ef7]">Contact</Link>
            </div>
          </div>

          {/* Middle Column: More by JASKI */}
          <div className="md:col-span-4">
            <p className="text-sm font-bold text-slate-900 dark:text-white">More by JASKI</p>
            <ul className="mt-3.5 space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
              {JASKI_PROJECTS.map((item) => {
                const Icon = item.kind === 'extension' ? AppWindow : Globe;
                return (
                  <li key={item.href}>
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group inline-flex items-center gap-2 transition-colors hover:text-[#4f6ef7] dark:hover:text-sky-400"
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-[#4f6ef7]" aria-hidden="true" />
                      <span>{item.label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Right Column: Founder & Connect */}
          <div className="md:col-span-3">
            <p className="text-sm font-bold text-slate-900 dark:text-white">Founder &amp; Connect</p>
            <p className="mt-3.5 text-xs font-bold text-slate-900 dark:text-slate-100">
              {FOUNDER_PROFILE.name}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {FOUNDER_PROFILE.role}
            </p>
            <ul className="mt-3 space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
              {FOUNDER_PROFILE.links.map((item) => {
                const isEmail = item.kind === 'email';
                return (
                  <li key={item.href}>
                    <a
                      href={item.href}
                      target={isEmail ? undefined : '_blank'}
                      rel={isEmail ? undefined : 'noopener noreferrer'}
                      className="group inline-flex items-center gap-2 transition-colors hover:text-[#4f6ef7] dark:hover:text-sky-400"
                    >
                      {isEmail ? (
                        <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-[#4f6ef7]" aria-hidden="true" />
                      ) : (
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-[#4f6ef7]" aria-hidden="true" />
                      )}
                      <span>{item.label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Bottom Legal & Repo Bar */}
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-slate-900/[0.08] pt-6 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <p>© 2026 SARA Systems (JASKI · AnyRemote). All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/security" className="hover:text-[#4f6ef7]">
              Security Policy
            </Link>
            <Link to="/about" className="hover:text-[#4f6ef7]">
              Founder &amp; JASKI
            </Link>
            <a
              href={FOUNDER_PROFILE.githubRepoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#4f6ef7]"
            >
              GitHub Repository
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};
