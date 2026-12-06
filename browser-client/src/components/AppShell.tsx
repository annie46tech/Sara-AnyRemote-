import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LogOut,
  MonitorSmartphone,
  QrCode,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, identity, expiresAtMs, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-sky-500/15 text-sky-400'
        : 'text-slate-300 hover:bg-slate-900 hover:text-white'
    }`;

  const minsRemaining = expiresAtMs
    ? Math.max(0, Math.round((expiresAtMs - Date.now()) / 60_000))
    : 0;

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link to="/dashboard" className="flex items-center gap-2 font-bold tracking-tight">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
                <MonitorSmartphone className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>Sara</span>
              <span className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
                AnyRemote Web
              </span>
            </Link>

            {user && (
              <nav className="hidden items-center gap-1 sm:flex" aria-label="Console navigation">
                <NavLink to="/dashboard" className={navClass}>
                  <span>Dashboard</span>
                </NavLink>
                <NavLink to="/pair" className={navClass}>
                  <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pair Device</span>
                </NavLink>
                <NavLink to="/settings" className={navClass}>
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Settings</span>
                </NavLink>
              </nav>
            )}
          </div>

          {user && (
            <div className="flex items-center gap-3">
              {identity && (
                <div
                  title="Local Ed25519 Browser Identity (IndexedDB)"
                  className="hidden items-center gap-1.5 rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1 font-mono text-xs text-sky-300 md:inline-flex"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>{identity.deviceId}</span>
                </div>
              )}

              <div className="hidden text-right text-xs sm:block">
                <p className="font-medium text-white">{user.displayName}</p>
                <p className="text-[11px] text-slate-400">Session ~{minsRemaining}m</p>
              </div>

              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1">{children}</main>
    </div>
  );
};
