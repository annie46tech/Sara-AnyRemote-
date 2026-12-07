import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { BrandLogoIcon } from './BrandIcons';
import { FOUNDER_PROFILE, JASKI_PROJECTS, SARA_FULL_NAME } from '../data/ecosystem';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-black/[0.06] dark:border-white/[0.06] bg-white/60 dark:bg-zinc-950/60 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-6 py-12 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Brand */}
          <div className="lg:col-span-5">
            <Link to="/" className="inline-flex items-center gap-3">
              <img
                src="/sara-logo.png"
                alt="SARA Official App Logo"
                className="h-10 w-10 rounded-xl shadow-md ring-1 ring-[#4f6ef7]/25"
              />
              <div>
                <div className="font-serif text-lg font-medium tracking-tight text-slate-900 dark:text-white">
                  SARA · AnyRemote
                </div>
                <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-slate-500 dark:text-zinc-400">
                  {SARA_FULL_NAME}
                </div>
              </div>
            </Link>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
              End-to-end encrypted, hardware-accelerated remote desktop and autonomous agent transport engineered for real-time control across Windows, Android, and Browser consoles.
            </p>
            <div className="mt-5 flex flex-wrap gap-4 text-xs font-medium text-slate-600 dark:text-zinc-400">
              <Link to="/" className="hover:text-[#4f6ef7] transition-colors">
                Overview
              </Link>
              <Link to="/downloads" className="hover:text-[#4f6ef7] transition-colors">
                Downloads
              </Link>
              <Link to="/features" className="hover:text-[#4f6ef7] transition-colors">
                Features
              </Link>
              <Link to="/about" className="hover:text-[#4f6ef7] transition-colors">
                Architecture
              </Link>
            </div>
          </div>

          {/* More by JASKI */}
          <div className="lg:col-span-4">
            <h3 className="text-xs font-mono uppercase tracking-[0.16em] text-slate-500 dark:text-zinc-400">
              More by JASKI
            </h3>
            <ul className="mt-4 space-y-2.5">
              {JASKI_PROJECTS.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    className="group inline-flex items-center gap-2.5 text-sm text-slate-700 hover:text-[#4f6ef7] dark:text-zinc-300 dark:hover:text-[#7c94fa] transition-colors"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-[#4f6ef7]/10 group-hover:text-[#4f6ef7] dark:bg-zinc-900 dark:text-zinc-300 dark:group-hover:bg-[#4f6ef7]/15 dark:group-hover:text-[#7c94fa] transition-colors">
                      <BrandLogoIcon kind={item.icon} className="h-4 w-4" />
                    </span>
                    <span className="font-medium">{item.label}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 opacity-45 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Founder & Connect */}
          <div className="lg:col-span-3">
            <h3 className="text-xs font-mono uppercase tracking-[0.16em] text-slate-500 dark:text-zinc-400">
              Founder &amp; Connect
            </h3>
            <div className="mt-4 flex items-center gap-3">
              <img
                src={FOUNDER_PROFILE.photoUrl}
                alt={FOUNDER_PROFILE.name}
                className="h-12 w-12 shrink-0 rounded-xl object-cover object-top ring-2 ring-[#4f6ef7]/25 shadow-sm"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  {FOUNDER_PROFILE.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-zinc-400">
                  {FOUNDER_PROFILE.role}
                </div>
              </div>
            </div>
            <ul className="mt-4 space-y-2">
              {FOUNDER_PROFILE.links.map((item) => {
                const isExternal = item.href.startsWith('http');
                return (
                  <li key={item.label}>
                    <a
                      href={item.href}
                      target={isExternal ? '_blank' : undefined}
                      rel={isExternal ? 'noreferrer' : undefined}
                      className="group inline-flex items-center gap-2.5 text-sm text-slate-700 hover:text-[#4f6ef7] dark:text-zinc-300 dark:hover:text-[#7c94fa] transition-colors"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-[#4f6ef7]/10 group-hover:text-[#4f6ef7] dark:bg-zinc-900 dark:text-zinc-300 dark:group-hover:bg-[#4f6ef7]/15 dark:group-hover:text-[#7c94fa] transition-colors">
                        <BrandLogoIcon kind={item.icon} className="h-4 w-4" />
                      </span>
                      <span>{item.label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-black/[0.06] pt-6 text-xs text-slate-500 dark:border-white/[0.06] dark:text-zinc-400 sm:flex-row sm:items-center">
          <div>© 2026 SARA · {SARA_FULL_NAME}. Built by {FOUNDER_PROFILE.name} (JASKI).</div>
          <div className="flex items-center gap-5">
            <a
              href={FOUNDER_PROFILE.portfolioUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-[#4f6ef7] transition-colors"
            >
              <BrandLogoIcon kind="portfolio" className="h-3.5 w-3.5" />
              Portfolio
            </a>
            <a
              href={FOUNDER_PROFILE.githubRepoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-[#4f6ef7] transition-colors"
            >
              <BrandLogoIcon kind="github" className="h-3.5 w-3.5" />
              GitHub Repository
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};
