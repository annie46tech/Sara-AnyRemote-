import React from 'react';
import { Link } from 'react-router-dom';
import { MonitorSmartphone, ShieldCheck } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-slate-200 bg-slate-100/60 dark:border-slate-800 dark:bg-slate-950">
      <div className="section-shell py-12">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <Link to="/" className="inline-flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <MonitorSmartphone className="h-5 w-5 text-sky-500" aria-hidden="true" />
              <span>AnyRemote</span>
            </Link>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Hardware-accelerated mobile-to-PC remote desktop control built around WebRTC, Media
              Foundation H.264 encoding, and explicit cryptographic device pairing.
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
              <span>Phase 2 Website • Release Version 0.2.0-beta.1</span>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-200">
              Product
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <Link to="/features" className="hover:text-sky-600 dark:hover:text-sky-400">
                  Features
                </Link>
              </li>
              <li>
                <Link to="/downloads" className="hover:text-sky-600 dark:hover:text-sky-400">
                  Downloads
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="hover:text-sky-600 dark:hover:text-sky-400">
                  How It Works
                </Link>
              </li>
              <li>
                <Link to="/beta" className="hover:text-sky-600 dark:hover:text-sky-400">
                  Beta Testing
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-200">
              Resources & Trust
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <Link to="/docs" className="hover:text-sky-600 dark:hover:text-sky-400">
                  Documentation
                </Link>
              </li>
              <li>
                <Link to="/security" className="hover:text-sky-600 dark:hover:text-sky-400">
                  Security &amp; Privacy
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-sky-600 dark:hover:text-sky-400">
                  About
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-sky-600 dark:hover:text-sky-400">
                  Contact &amp; Feedback
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col justify-between gap-4 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row dark:border-slate-800 dark:text-slate-500">
          <p>AnyRemote Project. Pre-public beta release preparation.</p>
          <p>Only verified signed installers are eligible for public download distribution.</p>
        </div>
      </div>
    </footer>
  );
};
