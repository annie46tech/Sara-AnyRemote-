import React, { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, Moon, MonitorSmartphone, Sparkles, Sun, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useMotionPreferences } from '../context/MotionContext';

const PRIMARY_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/features', label: 'Features' },
  { to: '/downloads', label: 'Downloads' },
  { to: '/how-it-works', label: 'Pipeline' },
  { to: '/docs', label: 'Docs' },
  { to: '/security', label: 'Security' },
  { to: '/contact', label: 'Contact' },
];

const WEB_APP_URL = (import.meta.env.VITE_WEB_APP_URL as string | undefined)?.trim() || '';

export const Navbar: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const { effectiveReducedMotion, toggleReducedMotion } = useMotionPreferences();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition-all ${
      isActive
        ? 'bg-[#4f6ef7]/10 font-semibold text-[#4f6ef7] dark:bg-[#4f6ef7]/20 dark:text-sky-300'
        : 'text-slate-600 hover:bg-slate-900/[0.03] hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.05] dark:hover:text-white'
    }`;

  return (
    <header
      className={`sticky top-0 z-40 transition-all duration-300 ${
        scrolled
          ? 'border-b border-slate-900/[0.08] bg-white/90 shadow-sm backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#030712]/90'
          : 'border-b border-transparent bg-transparent backdrop-blur-sm'
      }`}
    >
      <div className="section-shell flex h-[72px] items-center justify-between gap-3">
        {/* Left Brand Lockup */}
        <Link to="/" className="flex shrink-0 items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#4f6ef7]/40 bg-gradient-to-br from-[#4f6ef7]/10 to-[#7c3aed]/15 text-[#4f6ef7] shadow-sm dark:border-sky-400/40 dark:text-sky-300">
            <MonitorSmartphone className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="leading-tight">
            <span className="block text-[15px] font-bold tracking-tight text-slate-900 dark:text-white">
              SARA <span className="text-[#4f6ef7] dark:text-sky-400">AnyRemote</span>
            </span>
            <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
              Smart Autonomous Reasoning Agent
            </span>
          </span>
        </Link>

        {/* Center Nav Pills */}
        <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Primary navigation">
          {PRIMARY_LINKS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} className={linkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Right Controls & Pill CTA */}
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 xl:inline-flex dark:text-emerald-300">
            <span className="relative flex h-2 w-2 items-center justify-center" aria-hidden="true">
              <span className="sara-radar-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            <span>0.2.0-rc.2</span>
          </span>

          <button
            type="button"
            onClick={toggleReducedMotion}
            aria-pressed={effectiveReducedMotion}
            aria-label={effectiveReducedMotion ? 'Enable 3D motion effects' : 'Enable reduced motion mode'}
            title={
              effectiveReducedMotion
                ? 'Motion reduced (click to enable 3D effects)'
                : '3D Motion active (click to reduce motion)'
            }
            className={`inline-flex h-9 shrink-0 whitespace-nowrap items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition-colors ${
              effectiveReducedMotion
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'border-slate-900/10 bg-white/80 text-slate-600 hover:border-[#4f6ef7]/40 hover:text-[#4f6ef7] dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">{effectiveReducedMotion ? 'Reduced' : '3D FX'}</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-900/10 bg-white/80 text-slate-600 transition-colors hover:border-[#4f6ef7]/40 hover:text-[#4f6ef7] dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {WEB_APP_URL ? (
            <a
              href={WEB_APP_URL}
              rel="noopener noreferrer"
              className="btn-glass hidden whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold text-slate-700 sm:inline-flex dark:text-slate-200"
            >
              Web Console
            </a>
          ) : (
            <Link
              to="/beta"
              className="btn-luxury hidden whitespace-nowrap rounded-full px-5 py-2 text-xs font-semibold text-white sm:inline-flex"
            >
              Join Beta
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-expanded={mobileOpen}
            aria-label="Toggle navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-900/10 bg-white/85 text-slate-700 lg:hidden dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-slate-200 bg-white/95 px-5 py-4 backdrop-blur-xl lg:hidden dark:border-slate-800 dark:bg-[#030712]/95"
        >
          <div className="flex flex-col space-y-1">
            {[...PRIMARY_LINKS, { to: '/about', label: 'About' }].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={linkClass}
              >
                {item.label}
              </NavLink>
            ))}
            <div className="flex items-center gap-2 pt-3">
              <Link
                to="/downloads"
                onClick={() => setMobileOpen(false)}
                className="btn-glass flex-1 rounded-full px-3 py-2.5 text-center text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Downloads
              </Link>
              <Link
                to="/beta"
                onClick={() => setMobileOpen(false)}
                className="btn-luxury flex-1 rounded-full px-3 py-2.5 text-center text-xs font-semibold text-white"
              >
                Join Beta
              </Link>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
};
