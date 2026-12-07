import React from 'react';
import { Link } from 'react-router-dom';
import { MonitorSmartphone, ShieldCheck } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-slate-900/[0.08] bg-white/90 py-12 backdrop-blur-md dark:border-slate-800 dark:bg-[#030712]">
      <div className="section-shell grid items-start gap-8 md:grid-cols-3">
        {/* Left Brand */}
        <div>
          <Link to="/" className="inline-flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#4f6ef7]/35 bg-[#4f6ef7]/10 text-[#4f6ef7] dark:text-sky-400">
              <MonitorSmartphone className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="leading-tight">
              <span className="block text-sm font-bold text-slate-900 dark:text-white">
                Sara <span className="text-[#4f6ef7] dark:text-sky-400">AnyRemote</span>
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Windows · Android · Browser WebRTC
              </span>
            </span>
          </Link>
          <p className="mt-3 max-w-xs text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Hardware-accelerated mobile-to-PC remote desktop control engineered with cryptographic
            device trust.
          </p>
        </div>

        {/* Center Links */}
        <div className="grid grid-cols-2 gap-4 text-xs md:justify-self-center">
          <div className="space-y-2 text-slate-600 dark:text-slate-400">
            <p className="font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-200">
              Product
            </p>
            <ul className="space-y-1.5">
              <li>
                <Link to="/features" className="hover:text-[#4f6ef7]">
                  Features
                </Link>
              </li>
              <li>
                <Link to="/downloads" className="hover:text-[#4f6ef7]">
                  Downloads
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="hover:text-[#4f6ef7]">
                  Pipeline
                </Link>
              </li>
              <li>
                <Link to="/beta" className="hover:text-[#4f6ef7]">
                  Beta Access
                </Link>
              </li>
            </ul>
          </div>
          <div className="space-y-2 text-slate-600 dark:text-slate-400">
            <p className="font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-200">
              Resources
            </p>
            <ul className="space-y-1.5">
              <li>
                <Link to="/docs" className="hover:text-[#4f6ef7]">
                  Docs
                </Link>
              </li>
              <li>
                <Link to="/security" className="hover:text-[#4f6ef7]">
                  Security
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-[#4f6ef7]">
                  About
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[#4f6ef7]">
                  Contact
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Right Craft & Candidate Pill */}
        <div className="space-y-2 text-xs text-slate-500 md:text-right dark:text-slate-400">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/10 bg-slate-50 px-3 py-1 font-mono text-[11px] font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
            <span>Release Candidate 0.2.0-rc.2</span>
          </div>
          <p>Pre-public verification portal · Verified builds only.</p>
          <p className="text-[11px] text-slate-400">© 2026 Sara (AnyRemote) Project</p>
        </div>
      </div>
    </footer>
  );
};
