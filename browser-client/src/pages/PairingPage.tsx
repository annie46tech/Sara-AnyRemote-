import React, { useEffect, useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { CheckCircle2, KeyRound, QrCode, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import {
  saraApi,
  type PairingRecord,
  type RegisteredDevice,
  type TrustLinkRecord,
} from '../api/saraApi';
import { useAuth } from '../context/AuthContext';
import { utf8Encode } from '../crypto/baseCodecs';
import { computeShortAuthString } from '../crypto/identity';
import { parseAndVerifyPairingUri, type PairingUriData } from '../crypto/pairingUri';
import { sendWsPairRequest } from '../rtc/remoteSessionManager';

export const PairingPage: React.FC = () => {
  const { accessToken, identity, endpoints } = useAuth();

  const [rawQr, setRawQr] = useState('');
  const [parsedQr, setParsedQr] = useState<PairingUriData | null>(null);
  const [sasCode, setSasCode] = useState<string | null>(null);
  const [devices, setDevices] = useState<RegisteredDevice[]>([]);
  const [trustLinks, setTrustLinks] = useState<TrustLinkRecord[]>([]);
  const [selectedHostId, setSelectedHostId] = useState('');
  const [allowClipboard, setAllowClipboard] = useState(false);
  const [confirmedSas, setConfirmedSas] = useState(false);
  const [pendingPairing, setPendingPairing] = useState<PairingRecord | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    if (!accessToken) return;
    try {
      const [dRes, tRes] = await Promise.all([
        saraApi.listDevices(endpoints.apiBaseUrl, accessToken),
        saraApi.listTrustLinks(endpoints.apiBaseUrl, accessToken),
      ]);
      setDevices(dRes.devices);
      setTrustLinks(tRes.trustLinks);
      const firstHost = dRes.devices.find((d) => d.platform === 'windows' && !d.revokedAt);
      if (firstHost && !selectedHostId) {
        setSelectedHostId(firstHost.deviceId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load devices.');
    }
  };

  useEffect(() => {
    void loadData();
  }, [accessToken]);

  const handleVerifyQr = () => {
    setError(null);
    setStatusMessage(null);
    setConfirmedSas(false);
    try {
      const data = parseAndVerifyPairingUri(rawQr);
      setParsedQr(data);
      if (identity) {
        const sas = computeShortAuthString(
          data.hostEd25519Pub,
          identity.ed25519PublicKey,
          utf8Encode(data.pairingSecretB64Url)
        );
        setSasCode(sas);
      }
    } catch (err) {
      setParsedQr(null);
      setSasCode(null);
      setError(err instanceof Error ? err.message : 'Invalid QR pairing URI.');
    }
  };

  const handleConfirmQrPairing = async () => {
    if (!parsedQr || !confirmedSas || !accessToken || !identity) return;
    setError(null);
    try {
      const targetDevice = devices.find((d) => d.deviceId === parsedQr.hostId);
      if (targetDevice?.online) {
        await sendWsPairRequest({
          wsUrl: endpoints.signalingWsUrl,
          identity,
          hostId: parsedQr.hostId,
          pairingSecret: parsedQr.pairingSecretB64Url,
        });
      }
      const res = await saraApi.createPairing(endpoints.apiBaseUrl, accessToken, {
        hostDeviceId: parsedQr.hostId,
        clientDeviceId: identity.deviceId,
        allowClipboard,
      });
      const approved = await saraApi.respondPairing(
        endpoints.apiBaseUrl,
        accessToken,
        res.pairing.id,
        true
      );
      setPendingPairing(approved.pairing);
      setStatusMessage(
        `Trusted link activated with ${parsedQr.hostName} (${parsedQr.hostId}) after SAS ${sasCode} confirmation.`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pairing approval failed.');
    }
  };

  const handleAccountPair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !identity || !selectedHostId) return;
    setError(null);
    setStatusMessage(null);
    try {
      const res = await saraApi.createPairing(endpoints.apiBaseUrl, accessToken, {
        hostDeviceId: selectedHostId,
        clientDeviceId: identity.deviceId,
        allowClipboard,
      });
      setPendingPairing(res.pairing);
      setStatusMessage('Pairing request created. Approve below to grant this browser trust.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initiate pairing.');
    }
  };

  const handleApprovePending = async (approved: boolean) => {
    if (!pendingPairing || !accessToken) return;
    setError(null);
    try {
      const updated = await saraApi.respondPairing(
        endpoints.apiBaseUrl,
        accessToken,
        pendingPairing.id,
        approved
      );
      setPendingPairing(updated.pairing);
      setStatusMessage(
        approved
          ? `Pairing approved for ${updated.pairing.hostDeviceId}.`
          : 'Pairing rejected.'
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update pairing.');
    }
  };

  const handleRevokeTrust = async (link: TrustLinkRecord) => {
    if (!accessToken) return;
    try {
      await saraApi.revokeTrustLink(
        endpoints.apiBaseUrl,
        accessToken,
        link.hostDeviceId,
        link.clientDeviceId
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke trust link.');
    }
  };

  const windowsHosts = devices.filter((d) => d.platform === 'windows' && !d.revokedAt);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex items-center gap-2.5">
        <QrCode className="h-6 w-6 text-sky-400" aria-hidden="true" />
        <h1 className="text-2xl font-bold text-white">Pair Browser &amp; Manage Trust Links</h1>
      </div>
      <p className="mt-2 text-sm text-slate-400">
        Verify Windows Host cryptographic identity (`Ed25519` + 6-digit SAS) before granting browser
        remote-control access.
      </p>

      {error && (
        <div role="alert" className="mt-5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
          {error}
        </div>
      )}

      {statusMessage && (
        <div role="status" className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      <Tabs.Root defaultValue="qr" className="mt-6 rounded-xl border border-slate-800 bg-slate-900/70 p-6">
        <Tabs.List className="flex gap-2 border-b border-slate-800 pb-4">
          <Tabs.Trigger
            value="qr"
            className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-300 data-[state=active]:border-sky-500 data-[state=active]:bg-sky-500/10 data-[state=active]:text-sky-300"
          >
            QR Pairing URI &amp; SAS Check
          </Tabs.Trigger>
          <Tabs.Trigger
            value="account"
            className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-300 data-[state=active]:border-sky-500 data-[state=active]:bg-sky-500/10 data-[state=active]:text-sky-300"
          >
            Owned Host Pairing
          </Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content value="qr" className="mt-5 space-y-4">
          <div>
            <label htmlFor="qr-uri-input" className="block text-xs font-medium text-slate-300">
              Paste AnyRemote Pairing URI (`anyremote://pair?v=1&amp;...`)
            </label>
            <textarea
              id="qr-uri-input"
              rows={3}
              value={rawQr}
              onChange={(e) => setRawQr(e.target.value)}
              placeholder="anyremote://pair?v=1&hid=PC-XXXX-XXXX&..."
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-white"
            />
          </div>

          <button
            type="button"
            onClick={handleVerifyQr}
            className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
          >
            Verify Ed25519 Host Signature
          </button>

          {parsedQr && sasCode && (
            <div className="space-y-4 rounded-xl border border-emerald-500/30 bg-slate-950 p-4 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-white">{parsedQr.hostName}</p>
                  <p className="font-mono text-slate-400">{parsedQr.hostId}</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" /> Ed25519 Verified
                </span>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
                <p className="text-[11px] uppercase tracking-wider text-slate-400">
                  Short Authentication String (SAS)
                </p>
                <p className="mt-1 font-mono text-2xl font-bold tracking-widest text-sky-300">
                  {sasCode}
                </p>
              </div>

              <label className="flex items-center gap-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={confirmedSas}
                  onChange={(e) => setConfirmedSas(e.target.checked)}
                />
                <span>I confirm the 6-digit SAS code matches my Windows Host tray window.</span>
              </label>

              <button
                type="button"
                disabled={!confirmedSas}
                onClick={() => void handleConfirmQrPairing()}
                className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                Approve &amp; Trust Windows Host
              </button>
            </div>
          )}
        </Tabs.Content>

        <Tabs.Content value="account" className="mt-5 space-y-4">
          <form onSubmit={handleAccountPair} className="space-y-4 text-xs">
            <div>
              <label htmlFor="select-host" className="block font-medium text-slate-300">
                Select Registered Windows Host
              </label>
              <select
                id="select-host"
                value={selectedHostId}
                onChange={(e) => setSelectedHostId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                {windowsHosts.length === 0 && <option value="">No registered Windows hosts</option>}
                {windowsHosts.map((h) => (
                  <option key={h.deviceId} value={h.deviceId}>
                    {h.deviceName} ({h.deviceId})
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 text-slate-300">
              <input
                type="checkbox"
                checked={allowClipboard}
                onChange={(e) => setAllowClipboard(e.target.checked)}
              />
              <span>Allow clipboard synchronization when host permits it</span>
            </label>

            <button
              type="submit"
              disabled={!selectedHostId}
              className="rounded-lg bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
            >
              Initiate Account Pairing Request
            </button>
          </form>

          {pendingPairing && pendingPairing.status === 'pending' && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs">
              <div className="flex items-center gap-2 font-semibold text-amber-200">
                <ShieldAlert className="h-4 w-4" />
                <span>Explicit Confirmation Required ({pendingPairing.hostDeviceId})</span>
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleApprovePending(true)}
                  className="rounded-lg bg-emerald-600 px-3.5 py-1.5 font-semibold text-white hover:bg-emerald-500"
                >
                  Confirm &amp; Trust
                </button>
                <button
                  type="button"
                  onClick={() => void handleApprovePending(false)}
                  className="rounded-lg border border-slate-700 px-3.5 py-1.5 text-slate-200 hover:bg-slate-800"
                >
                  Reject
                </button>
              </div>
            </div>
          )}
        </Tabs.Content>
      </Tabs.Root>

      {/* Active Trusted Pairings Table */}
      <section className="mt-8 rounded-xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Active Cryptographic Trust Links ({trustLinks.length})
          </h2>
        </div>

        <div className="mt-4 space-y-2">
          {trustLinks.length === 0 ? (
            <p className="text-xs text-slate-500">No active trust links found.</p>
          ) : (
            trustLinks.map((link) => (
              <div
                key={link.id}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-4 py-2.5 text-xs"
              >
                <div>
                  <p className="font-mono text-white">
                    {link.clientDeviceId} ↔ {link.hostDeviceId}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Approved {new Date(link.approvedAt).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRevokeTrust(link)}
                  className="inline-flex items-center gap-1 rounded border border-rose-500/30 px-2.5 py-1 text-rose-300 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Revoke Trust</span>
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
