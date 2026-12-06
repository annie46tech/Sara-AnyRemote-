import React from 'react';
import { FileLock2, Fingerprint, KeyRound, Lock, ShieldCheck, ShieldOff } from 'lucide-react';

const SECURITY_PILLARS = [
  {
    icon: Lock,
    title: 'DTLS-SRTP Encrypted Streams',
    detail:
      'Every WebRTC video track and SCTP input DataChannel negotiates DTLS-SRTP encryption with fingerprint verification inside the SDP handshake.',
  },
  {
    icon: Fingerprint,
    title: 'Ed25519 + HPKE Device Trust',
    detail:
      'Both Windows Host and Mobile Client generate persistent Ed25519 keys. QR pairing encrypts enrollment tokens using RFC 9180 HPKE (X25519 + HKDF-SHA256).',
  },
  {
    icon: KeyRound,
    title: 'Short Authentication String (SAS)',
    detail:
      'Pairing surfaces a human-verifiable authentication fingerprint so users can reject unexpected MITM pairing attempts before granting control.',
  },
  {
    icon: ShieldOff,
    title: 'Automatic ReleaseAllInputs Failsafe',
    detail:
      'If mobile Wi-Fi drops or a session ends abruptly while Ctrl/Alt/Shift or mouse buttons are pressed, the Windows Host releases every active virtual key automatically.',
  },
  {
    icon: FileLock2,
    title: 'No Unattended Background Scraping',
    detail:
      'Screen capture and input injection only activate for explicitly paired, authenticated sessions managed from the Windows Host tray.',
  },
  {
    icon: ShieldCheck,
    title: 'Transparent Privacy & Beta Telemetry',
    detail:
      'In Phase 1 LAN mode, video and input packets remain strictly on your local network. This website stores zero tracking cookies and exposes zero private API keys.',
  },
];

export const SecurityPage: React.FC = () => {
  return (
    <div className="section-shell py-14 lg:py-20">
      <div className="max-w-3xl">
        <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
          Security &amp; Privacy
        </span>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          Zero-Trust Pairing &amp; End-to-End Transport Security
        </h1>
        <p className="mt-3 text-slate-600 dark:text-slate-400">
          Remote desktop control carries full system privilege. AnyRemote verifies cryptographic
          identity before rendering a single desktop frame.
        </p>
      </div>

      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {SECURITY_PILLARS.map((item) => (
          <div key={item.title} className="surface-card">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <item.icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
              {item.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {item.detail}
            </p>
          </div>
        ))}
      </div>

      <section className="surface-card mt-12">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Beta Website Privacy Notice
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          This pre-launch platform collects beta registrations and contact inquiries only when the
          future backend API is explicitly enabled with explicit user consent. In current
          Development Mode, submitted form values remain in your browser tab strictly for local
          validation and are never silently uploaded or sold to third parties.
        </p>
      </section>
    </div>
  );
};
