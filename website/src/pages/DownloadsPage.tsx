import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { CheckCircle2, Clock, Download, FileCheck2, Globe, ShieldAlert, X } from 'lucide-react';
import { RELEASE_ARTIFACTS, type ReleaseArtifact } from '../data/releases';
import { StatusBanner } from '../components/StatusBanner';

const WEB_APP_URL = (import.meta.env.VITE_WEB_APP_URL as string | undefined)?.trim() || '';

export const DownloadsPage: React.FC = () => {
  const [selectedArtifact, setSelectedArtifact] = useState<ReleaseArtifact | null>(null);

  return (
    <div className="section-shell py-14 lg:py-20">
      <div className="max-w-3xl">
        <span className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
          Download Center
        </span>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          Verified Release Artifacts &amp; System Requirements
        </h1>
        <p className="mt-3 text-slate-600 dark:text-slate-400">
          AnyRemote publishes installers only after code signing, checksum publication, and target
          environment validation are complete.
        </p>
      </div>

      <div className="mt-6">
        <StatusBanner
          title="Strict Release Verification Policy"
          description="Windows Host 0.2.0-beta.1 installer and Android Client 0.2.0-beta.1+2 signed APK have been compiled and locally verified. Public CDN downloads remain in Coming Soon state until commercial Authenticode signing (Windows) and physical-device Wi-Fi sign-off (Android) are completed."
        />
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-3">
        {RELEASE_ARTIFACTS.map((artifact) => {
          const isReady = artifact.status === 'ready' && artifact.downloadUrl !== null;

          return (
            <article key={artifact.id} className="surface-card flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      {artifact.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {artifact.platformLabel}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      isReady
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {isReady ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>Verified</span>
                      </>
                    ) : (
                      <>
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>Coming Soon</span>
                      </>
                    )}
                  </span>
                </div>

                <dl className="mt-5 space-y-2 border-y border-slate-200 py-4 text-xs dark:border-slate-800">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Version</dt>
                    <dd className="font-mono font-medium text-slate-900 dark:text-slate-200">
                      {artifact.version}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Build Date</dt>
                    <dd className="text-slate-900 dark:text-slate-200">{artifact.releaseDate}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Format</dt>
                    <dd className="text-right text-slate-900 dark:text-slate-200">
                      {artifact.fileType}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Size</dt>
                    <dd className="text-right font-mono text-slate-900 dark:text-slate-200">
                      {artifact.fileSize}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Release Notes
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                    {artifact.changelog.map((line) => (
                      <li key={line}>• {line}</li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Minimum Requirements
                  </p>
                  <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                    {artifact.minRequirements.map((req) => (
                      <li key={req}>• {req}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-6 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {artifact.statusReason}
                </p>

                <div className="flex flex-wrap gap-2">
                  {isReady && artifact.downloadUrl ? (
                    <a
                      href={artifact.downloadUrl}
                      rel="noopener noreferrer"
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Download Verified Build</span>
                    </a>
                  ) : (
                    <Link
                      to="/beta"
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Coming Soon — Notify Me</span>
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedArtifact(artifact)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Checksums &amp; Install</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Browser Remote Access Entry Point */}
      <section className="surface-card mt-10">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
              <Globe className="h-4 w-4" aria-hidden="true" />
              <span>Sara Web Browser Client (Phase 5)</span>
            </div>
            <h2 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
              Browser-Based Remote Desktop Console
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Standalone React + WebRTC browser client with Ed25519/HPKE identity, pairing
              approval, and DataChannel input. Public subdomain hosting (e.g.,{' '}
              <code className="font-mono">app.&lt;domain&gt;</code> alongside{' '}
              <code className="font-mono">api</code> and{' '}
              <code className="font-mono">signal</code>) launches after Phase 6 infrastructure
              approval.
            </p>
          </div>
          {WEB_APP_URL ? (
            <a
              href={WEB_APP_URL}
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-500"
            >
              <Globe className="h-4 w-4" aria-hidden="true" />
              <span>Open Sara Web Console</span>
            </a>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Browser Console — Staging Prep Complete</span>
            </span>
          )}
        </div>
      </section>

      {/* Radix Dialog for SHA-256 + Install Steps */}
      <Dialog.Root
        open={selectedArtifact !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedArtifact(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[85vh] w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            {selectedArtifact && (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <Dialog.Title className="text-lg font-bold text-slate-900 dark:text-white">
                      {selectedArtifact.name} ({selectedArtifact.version})
                    </Dialog.Title>
                    <Dialog.Description className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {selectedArtifact.signingState}
                    </Dialog.Description>
                  </div>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label="Close checksum modal"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </Dialog.Close>
                </div>

                <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    SHA-256 Verification Digest
                  </p>
                  <code className="mt-1.5 block break-all font-mono text-xs text-slate-900 dark:text-sky-300">
                    {selectedArtifact.sha256}
                  </code>
                </div>

                <div className="mt-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Installation Instructions
                  </h3>
                  <ol className="mt-2.5 list-decimal space-y-2 pl-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {selectedArtifact.installSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>

                <div className="mt-5 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Never execute unsigned binaries claiming to be AnyRemote outside your own
                    verified local build environment.
                  </span>
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
};
