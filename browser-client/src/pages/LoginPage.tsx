import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as Tabs from '@radix-ui/react-tabs';
import { KeyRound, MonitorSmartphone, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../api/saraApi';
import type { BrowserEnvironment } from '../config/env';

export const LoginPage: React.FC = () => {
  const { login, registerAccount, endpoints, setEndpoints, authError, identity } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [envChoice, setEnvChoice] = useState<BrowserEnvironment>(endpoints.environment);
  const [apiUrl, setApiUrl] = useState(endpoints.apiBaseUrl);
  const [wsUrl, setWsUrl] = useState(endpoints.signalingWsUrl);
  const [error, setError] = useState<string | null>(authError);
  const [busy, setBusy] = useState(false);

  const applyEndpoints = (): boolean => {
    const err = setEndpoints({
      ...endpoints,
      environment: envChoice,
      apiBaseUrl: apiUrl.trim(),
      signalingWsUrl: wsUrl.trim(),
    });
    if (err) {
      setError(err);
      return false;
    }
    return true;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!applyEndpoints()) return;
    setBusy(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!applyEndpoints()) return;
    setBusy(true);
    try {
      await registerAccount(email, password, displayName, inviteCode);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to register account.');
    } finally {
      setBusy(false);
    }
  };

  const handleEnvPreset = (nextEnv: BrowserEnvironment) => {
    setEnvChoice(nextEnv);
    if (nextEnv === 'localDev') {
      setApiUrl('http://127.0.0.1:8787');
      setWsUrl('ws://127.0.0.1:8787/ws');
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-4 py-12">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
            <MonitorSmartphone className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-white">Sara Web Remote Console</h1>
            <p className="text-xs text-slate-400">AnyRemote Browser Client (v0.2.0-rc.2)</p>
          </div>
        </div>

        <Tabs.Root defaultValue="login" className="mt-6">
          <Tabs.List className="grid grid-cols-2 gap-1 rounded-lg bg-slate-950 p-1">
            <Tabs.Trigger
              value="login"
              className="rounded-md py-1.5 text-xs font-semibold text-slate-400 data-[state=active]:bg-slate-800 data-[state=active]:text-white"
            >
              Sign In
            </Tabs.Trigger>
            <Tabs.Trigger
              value="register"
              className="rounded-md py-1.5 text-xs font-semibold text-slate-400 data-[state=active]:bg-slate-800 data-[state=active]:text-white"
            >
              Create Account
            </Tabs.Trigger>
          </Tabs.List>

          <Tabs.Content value="login" className="mt-5">
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-medium text-slate-300">
                  Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="login-password" className="block text-xs font-medium text-slate-300">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="reg-invite" className="block text-xs font-medium text-slate-300">
                  Beta Invite Code (required for private beta)
                </label>
                <input
                  id="reg-invite"
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="sara-beta-..."
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-60"
              >
                {busy ? 'Authenticating...' : 'Sign In to Sara'}
              </button>
            </form>
          </Tabs.Content>

          <Tabs.Content value="register" className="mt-5">
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label htmlFor="reg-name" className="block text-xs font-medium text-slate-300">
                  Display Name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  minLength={2}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="reg-email" className="block text-xs font-medium text-slate-300">
                  Email
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="reg-password" className="block text-xs font-medium text-slate-300">
                  Password (10+ characters)
                </label>
                <input
                  id="reg-password"
                  type="password"
                  required
                  minLength={10}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="reg-invite" className="block text-xs font-medium text-slate-300">
                  Beta Invite Code (required for private beta)
                </label>
                <input
                  id="reg-invite"
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="sara-beta-..."
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-60"
              >
                {busy ? 'Creating Account...' : 'Register Account'}
              </button>
            </form>
          </Tabs.Content>
        </Tabs.Root>

        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </p>
        )}

        <details className="mt-5 border-t border-slate-800 pt-4 text-xs">
          <summary className="cursor-pointer font-medium text-slate-400 hover:text-slate-200">
            Signaling Environment ({envChoice})
          </summary>
          <div className="mt-3 space-y-2.5">
            <select
              aria-label="Backend Environment"
              value={envChoice}
              onChange={(e) => handleEnvPreset(e.target.value as BrowserEnvironment)}
              className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            >
              <option value="localDev">Local Dev (127.0.0.1)</option>
              <option value="cloudStaging">Cloud Staging (HTTPS / WSS)</option>
              <option value="production">Production (HTTPS / WSS)</option>
            </select>
            <input
              aria-label="API Base URL"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="https://api.example.com"
              className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
            />
            <input
              aria-label="WebSocket Signaling URL"
              value={wsUrl}
              onChange={(e) => setWsUrl(e.target.value)}
              placeholder="wss://signal.example.com/ws"
              className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
            />
          </div>
        </details>

        <div className="mt-5 flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-[11px] text-slate-400">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>
            Access tokens stay in memory only (never stored in localStorage). Browser Ed25519 keys
            {identity ? ` (${identity.deviceId})` : ''} are stored locally in IndexedDB.
          </span>
        </div>

        <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Paired PC cryptographic verification remains enforced per session.</span>
        </div>
      </div>
    </div>
  );
};
