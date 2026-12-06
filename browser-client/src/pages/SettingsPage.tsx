import React, { useEffect, useState } from 'react';
import * as Switch from '@radix-ui/react-switch';
import { Globe, Lock, ShieldCheck, Sliders, Trash2 } from 'lucide-react';
import { saraApi, type TrustLinkRecord } from '../api/saraApi';
import { useAuth } from '../context/AuthContext';
import type { BrowserEnvironment } from '../config/env';

export const SettingsPage: React.FC = () => {
  const {
    accessToken,
    identity,
    endpoints,
    settings,
    setEndpoints,
    updateSettings,
    resetBrowserIdentity,
  } = useAuth();

  const [envChoice, setEnvChoice] = useState<BrowserEnvironment>(endpoints.environment);
  const [apiUrl, setApiUrl] = useState(endpoints.apiBaseUrl);
  const [wsUrl, setWsUrl] = useState(endpoints.signalingWsUrl);
  const [stunInput, setStunInput] = useState(endpoints.fallbackStunUrls.join(', '));
  const [trustLinks, setTrustLinks] = useState<TrustLinkRecord[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadLinks = async () => {
    if (!accessToken) return;
    try {
      const res = await saraApi.listTrustLinks(endpoints.apiBaseUrl, accessToken);
      setTrustLinks(res.trustLinks);
    } catch {
      // ignore if offline
    }
  };

  useEffect(() => {
    void loadLinks();
  }, [accessToken]);

  const handleSaveConnection = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const err = setEndpoints({
      environment: envChoice,
      apiBaseUrl: apiUrl.trim(),
      signalingWsUrl: wsUrl.trim(),
      fallbackStunUrls: stunInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
    if (err) {
      setError(err);
      return;
    }
    setMessage('Connection preferences updated in memory for this browser session.');
  };

  const handleRevoke = async (link: TrustLinkRecord) => {
    if (!accessToken) return;
    await saraApi.revokeTrustLink(
      endpoints.apiBaseUrl,
      accessToken,
      link.hostDeviceId,
      link.clientDeviceId
    );
    await loadLinks();
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Console &amp; Security Settings</h1>
        <p className="mt-1 text-sm text-slate-400">
          Manage streaming defaults, remote input safety, trusted pairings, and signaling endpoints.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}
      {message && (
        <div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          {message}
        </div>
      )}

      {/* Display & Input Settings */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-6">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-sky-400" />
          <h2 className="text-base font-semibold text-white">Display &amp; Input Preferences</h2>
        </div>

        <div className="mt-4 grid gap-4 text-xs sm:grid-cols-3">
          <div>
            <label htmlFor="pref-res" className="block text-slate-300">
              Target Resolution
            </label>
            <select
              id="pref-res"
              value={settings.preferredResolution}
              onChange={(e) =>
                updateSettings({ preferredResolution: e.target.value as '1080p' | '720p' })
              }
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            >
              <option value="1080p">1080p (FHD)</option>
              <option value="720p">720p (Bandwidth Saver)</option>
            </select>
          </div>

          <div>
            <label htmlFor="pref-fps" className="block text-slate-300">
              Target Frame Rate
            </label>
            <select
              id="pref-fps"
              value={settings.preferredFps}
              onChange={(e) => updateSettings({ preferredFps: Number(e.target.value) as 60 | 30 })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            >
              <option value={60}>60 FPS</option>
              <option value={30}>30 FPS</option>
            </select>
          </div>

          <div>
            <label htmlFor="pref-ptr" className="block text-slate-300">
              Default Pointer Mode
            </label>
            <select
              id="pref-ptr"
              value={settings.pointerMode}
              onChange={(e) =>
                updateSettings({ pointerMode: e.target.value as 'direct' | 'touchpad' })
              }
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            >
              <option value="direct">Direct Cursor (MouseAbs)</option>
              <option value="touchpad">Touchpad Pointer Lock (MouseRel)</option>
            </select>
          </div>
        </div>

        <div className="mt-5 space-y-3 border-t border-slate-800 pt-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-300">Explicit Clipboard Sync Prompts</span>
            <Switch.Root
              checked={settings.allowClipboardPrompt}
              onCheckedChange={(v) => updateSettings({ allowClipboardPrompt: v })}
              aria-label="Explicit Clipboard Sync Prompts"
              className="h-5 w-9 rounded-full bg-slate-700 data-[state=checked]:bg-sky-600"
            >
              <Switch.Thumb className="block h-4 w-4 translate-x-0.5 rounded-full bg-white transition-transform data-[state=checked]:translate-x-4" />
            </Switch.Root>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-300">Fullscreen Keyboard Capture Hint</span>
            <Switch.Root
              checked={settings.lockFullscreenKeys}
              onCheckedChange={(v) => updateSettings({ lockFullscreenKeys: v })}
              aria-label="Fullscreen Keyboard Capture Hint"
              className="h-5 w-9 rounded-full bg-slate-700 data-[state=checked]:bg-sky-600"
            >
              <Switch.Thumb className="block h-4 w-4 translate-x-0.5 rounded-full bg-white transition-transform data-[state=checked]:translate-x-4" />
            </Switch.Root>
          </div>
        </div>
      </section>

      {/* Connection Preferences */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-6">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-sky-400" />
          <h2 className="text-base font-semibold text-white">Connection &amp; STUN Endpoints</h2>
        </div>

        <form onSubmit={handleSaveConnection} className="mt-4 space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="set-env" className="block text-slate-300">
                Environment
              </label>
              <select
                id="set-env"
                value={envChoice}
                onChange={(e) => setEnvChoice(e.target.value as BrowserEnvironment)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="localDev">Local Dev</option>
                <option value="cloudStaging">Cloud Staging (HTTPS/WSS)</option>
                <option value="production">Production (HTTPS/WSS)</option>
              </select>
            </div>
            <div>
              <label htmlFor="set-api" className="block text-slate-300">
                API Base URL
              </label>
              <input
                id="set-api"
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label htmlFor="set-ws" className="block text-slate-300">
                Signaling WebSocket URL
              </label>
              <input
                id="set-ws"
                value={wsUrl}
                onChange={(e) => setWsUrl(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="set-stun" className="block text-slate-300">
              Optional STUN Fallback URLs (TURN credentials stay server-side only)
            </label>
            <input
              id="set-stun"
              value={stunInput}
              onChange={(e) => setStunInput(e.target.value)}
              placeholder="stun:stun.example.com:3478"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-white"
            />
          </div>

          <button
            type="submit"
            className="rounded-lg bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-500"
          >
            Apply Connection Settings
          </button>
        </form>
      </section>

      {/* Trusted Devices & Browser Key Storage */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-6 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">Security &amp; Cryptographic Storage</h2>
          </div>
          <button
            type="button"
            onClick={() => void resetBrowserIdentity()}
            className="rounded-lg border border-rose-500/40 px-3 py-1.5 font-medium text-rose-300 hover:bg-rose-500/10"
          >
            Rotate Browser Keypair
          </button>
        </div>

        <div className="mt-3 space-y-2 text-slate-300">
          <p className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 text-emerald-400" />
            <span>
              Browser Device ID: <code className="font-mono text-sky-300">{identity?.deviceId ?? '...'}</code>
            </span>
          </p>
          <p className="text-slate-400">
            Session JWTs live strictly in JavaScript heap memory (zero <code>localStorage</code>{' '}
            exposure). Private keys reside in IndexedDB and are never exported over HTTP.
          </p>
        </div>

        <div className="mt-5 space-y-2 border-t border-slate-800 pt-4">
          <p className="font-semibold text-slate-300">Trusted Pairings ({trustLinks.length})</p>
          {trustLinks.map((link) => (
            <div
              key={link.id}
              className="flex items-center justify-between rounded border border-slate-800 bg-slate-950 px-3 py-2"
            >
              <span className="font-mono text-slate-200">
                {link.clientDeviceId} ↔ {link.hostDeviceId}
              </span>
              <button
                type="button"
                onClick={() => void handleRevoke(link)}
                className="inline-flex items-center gap-1 text-rose-300 hover:text-rose-200"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Revoke</span>
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
