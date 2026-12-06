import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Ban,
  Laptop,
  MonitorPlay,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  saraApi,
  type RegisteredDevice,
  type SessionMetadata,
  type TrustLinkRecord,
} from '../api/saraApi';
import { useAuth } from '../context/AuthContext';

export const DashboardPage: React.FC = () => {
  const { user, accessToken, identity, endpoints } = useAuth();
  const navigate = useNavigate();

  const [devices, setDevices] = useState<RegisteredDevice[]>([]);
  const [trustLinks, setTrustLinks] = useState<TrustLinkRecord[]>([]);
  const [sessions, setSessions] = useState<SessionMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const [devRes, trustRes, sessRes] = await Promise.all([
        saraApi.listDevices(endpoints.apiBaseUrl, accessToken),
        saraApi.listTrustLinks(endpoints.apiBaseUrl, accessToken),
        saraApi.listSessions(endpoints.apiBaseUrl, accessToken),
      ]);
      setDevices(devRes.devices);
      setTrustLinks(trustRes.trustLinks);
      setSessions(sessRes.sessions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, endpoints.apiBaseUrl]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleRevoke = async (deviceId: string) => {
    if (!accessToken) return;
    try {
      await saraApi.revokeDevice(endpoints.apiBaseUrl, accessToken, deviceId, 'Revoked via Sara Web Console');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Revocation failed.');
    }
  };

  const windowsHosts = devices.filter((d) => d.platform === 'windows' && !d.revokedAt);
  const isHostPairedWithThisBrowser = (hostId: string) =>
    Boolean(
      identity &&
        trustLinks.some(
          (t) => t.hostDeviceId === hostId && t.clientDeviceId === identity.deviceId
        )
    );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">Sara Remote Control Dashboard</h1>
          <p className="mt-1 text-sm text-slate-400">
            Signed in as {user?.displayName} ({user?.email}) • Browser ID:{' '}
            <code className="font-mono text-sky-300">{identity?.deviceId ?? '...'}</code>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <Link
            to="/pair"
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500"
          >
            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pair Windows Host</span>
          </Link>
        </div>
      </div>

      {error && (
        <div role="alert" className="mt-6 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Windows Host Cards */}
      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
          Windows Desktop Hosts
        </h2>
        {windowsHosts.length === 0 ? (
          <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-sm text-slate-400">
            No Windows hosts registered to this account yet. Pair a PC on the Pair Device tab or
            link your Windows Tray App using this account.
          </div>
        ) : (
          <div className="mt-3 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {windowsHosts.map((host) => {
              const paired = isHostPairedWithThisBrowser(host.deviceId);
              return (
                <div
                  key={host.deviceId}
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <Laptop className="h-5 w-5 text-sky-400" aria-hidden="true" />
                        <div>
                          <h3 className="font-semibold text-white">{host.deviceName}</h3>
                          <p className="font-mono text-xs text-slate-400">{host.deviceId}</p>
                        </div>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          host.online
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {host.online ? 'Online' : 'Offline'}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center gap-2 text-xs">
                      <ShieldCheck
                        className={`h-3.5 w-3.5 ${paired ? 'text-emerald-400' : 'text-amber-400'}`}
                      />
                      <span className="text-slate-300">
                        {paired
                          ? 'Trusted by this browser key'
                          : 'Requires pairing confirmation before session'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 flex gap-2">
                    <button
                      type="button"
                      disabled={!paired}
                      onClick={() =>
                        navigate(`/remote/${encodeURIComponent(host.deviceId)}`, { state: { host } })
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                    >
                      <MonitorPlay className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{paired ? 'Connect' : 'Pair Required'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRevoke(host.deviceId)}
                      aria-label={`Revoke ${host.deviceName}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-2.5 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/10"
                    >
                      <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Revoke</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Registered Devices & Recent Sessions */}
      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            All Registered Devices ({devices.length})
          </h2>
          <div className="mt-4 space-y-2.5">
            {devices.map((d) => (
              <div
                key={d.deviceId}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  {d.platform === 'windows' ? (
                    <Laptop className="h-4 w-4 text-sky-400" />
                  ) : (
                    <Smartphone className="h-4 w-4 text-cyan-400" />
                  )}
                  <div>
                    <p className="font-medium text-white">{d.deviceName}</p>
                    <p className="font-mono text-[11px] text-slate-400">
                      {d.deviceId} • {d.platform}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                      d.revokedAt
                        ? 'bg-rose-500/15 text-rose-300'
                        : d.online
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {d.revokedAt ? 'Revoked' : d.online ? 'Online' : 'Offline'}
                  </span>
                  {!d.revokedAt && (
                    <button
                      type="button"
                      onClick={() => void handleRevoke(d.deviceId)}
                      className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:border-rose-500/40 hover:text-rose-300"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Recent Session Metadata
            </h2>
          </div>
          {sessions.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">No session history recorded yet.</p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {sessions.slice(0, 8).map((s) => (
                <div
                  key={s.sessionId}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-mono text-white">
                      {s.clientDeviceId} → {s.hostDeviceId}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {new Date(s.startedAt).toLocaleString()}
                    </p>
                  </div>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                    {s.state}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
