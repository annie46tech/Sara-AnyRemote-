import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, Moon, MonitorSmartphone, Sparkles, Sun, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useMotionPreferences } from '../context/MotionContext';

const PRIMARY_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/features', label: 'Features' },
  { to: '/downloads', label: 'Downloads' },
  { to: '/how-it-works', label: 'How It Works' },
  { to: '/docs', label: 'Docs' },
  { to: '/security', label: 'Security' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];

const WEB_APP_URL = (import.meta.env.VITE_WEB_APP_URL as string | undefined)?.trim() || '';

export const Navbar: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const { effectiveReducedMotion, toggleReducedMotion } = useMotionPreferences();
  const [mobileOpen, setMobileOpen] = useState(false);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400'
        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/90">
      <div className="section-shell flex h-16 items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-sky-400 dark:bg-sky-500/15">
            <MonitorSmartphone className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-base font-bold text-slate-900 dark:text-white">Sara</span>
          <span className="hidden rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400 sm:inline-block">
            AnyRemote
          </span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
          {PRIMARY_LINKS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} className={linkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleReducedMotion}
            aria-pressed={effectiveReducedMotion}
            aria-label={effectiveReducedMotion ? 'Enable 3D motion effects' : 'Enable reduced motion mode'}
            title={effectiveReducedMotion ? 'Motion reduced (click to enable 3D effects)' : '3D Motion active (click to reduce motion)'}
            className={`inline-flex h-9 shrink-0 whitespace-nowrap items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
              effectiveReducedMotion
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">{effectiveReducedMotion ? 'Reduced' : '3D FX'}</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-white"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {WEB_APP_URL ? (
            <a
              href={WEB_APP_URL}
              rel="noopener noreferrer"
              className="hidden whitespace-nowrap rounded-lg border border-sky-500/40 px-3 py-2 text-xs font-semibold text-sky-600 transition-colors hover:bg-sky-500/10 sm:inline-flex dark:text-sky-400"
            >
              Web Console
            </a>
          ) : (
            <Link
              to="/downloads"
              className="hidden whitespace-nowrap rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 sm:inline-flex dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Web Console
            </Link>
          )}

          <Link
            to="/beta"
            className="hidden whitespace-nowrap rounded-lg bg-sky-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-sky-500 sm:inline-flex"
          >
            Join Beta
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-expanded={mobileOpen}
            aria-label="Toggle navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 lg:hidden dark:border-slate-800 dark:text-slate-200"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden dark:border-slate-800 dark:bg-slate-950"
        >
          <div className="flex flex-col gap-1">
            {PRIMARY_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={linkClass}
                onClick={() => setMobileOpen(false)}
              >
                {item.label}
              </NavLink>
            ))}
            <Link
              to="/beta"
              onClick={() => setMobileOpen(false)}
              className="mt-2 rounded-lg bg-sky-600 px-3.5 py-2 text-center text-sm font-medium text-white hover:bg-sky-500"
            >
              Join Beta
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
};
