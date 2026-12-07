import React, { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  Globe,
  ShieldAlert,
  X,
} from 'lucide-react';
import { StatusBanner } from './StatusBanner';
import { type ReleaseArtifact, type ReleaseChannel } from '../data/releases';
import { useReleaseManifest } from '../hooks/useReleaseManifest';

const WEB_APP_URL = (import.meta.env.VITE_WEB_APP_URL as string | undefined)?.trim() || '';

const CHANNEL_ORDER: ReleaseChannel[] = ['rc', 'beta', 'stable'];

export interface DownloadCenterSectionProps {
  compact?: boolean;
}

export const DownloadCenterSection: React.FC<DownloadCenterSectionProps> = ({ compact = false }) => {
  const { manifest } = useReleaseManifest();
  const [activeChannel, setActiveChannel] = useState<ReleaseChannel>(manifest.defaultChannel);
  const [selectedArtifact, setSelectedArtifact] = useState<ReleaseArtifact | null>(null);

  const visibleArtifacts = manifest.artifacts.filter(
    (item) => (item.channel ?? 'rc') === activeChannel
  );
  const channelMeta = manifest.channels[activeChannel];
  const hasReadyArtifacts = visibleArtifacts.some(
    (item) => item.status === 'ready' && item.downloadUrl !== null
  );

  return (
    <section
      id="download-center"
      aria-labelledby="download-center-heading"
      className={compact ? 'section-shell py-16 lg:py-24' : 'section-shell py-14 lg:py-20'}
    >
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div className="max-w-2xl lg:max-w-xl">
          <span className="section-tag">Manifest-Driven Releases</span>
          {compact ? (
            <h2
              id="download-center-heading"
              className="mt-4 font-serif text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl dark:text-white"
            >
              Verified Release <span className="sara-grad-text">Artifacts</span>
            </h2>
          ) : (
            <h1
              id="download-center-heading"
              className="mt-4 font-serif text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl dark:text-white"
            >
              Verified Release Artifacts &amp; System Requirements
            </h1>
          )}
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
            Verify every installer against its SHA-256 digest before running. Hosted via{' '}
            {manifest.githubReleasesBaseUrl ? (
              <a
                href={manifest.githubReleasesBaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#4f6ef7] underline decoration-[#4f6ef7]/40 underline-offset-2 hover:text-[#3b5bdb] dark:text-sky-400"
              >
                GitHub Releases
              </a>
            ) : (
              'GitHub Releases'
            )}
            .
          </p>
        </div>

        {/* Channel Switcher: Release Candidate / Beta / Stable */}
        <div
          className="inline-flex shrink-0 flex-wrap gap-1.5 rounded-full border border-slate-900/[0.08] bg-white/90 p-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          role="tablist"
          aria-label="Release channels"
        >
          {CHANNEL_ORDER.map((ch) => {
            const active = ch === activeChannel;
            return (
              <button
                key={ch}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveChannel(ch)}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wide transition-colors ${
                  active
                    ? 'btn-luxury text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {ch === 'rc' ? 'Release Candidate' : ch === 'beta' ? 'Beta Archive' : 'Stable'}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-6">
        <StatusBanner
          title={channelMeta?.label ?? 'Verified Release Channel'}
          description={
            channelMeta?.description ??
            'Download verified installers from GitHub Releases and verify SHA-256 checksums before installation.'
          }
          showDevModeSuffix={false}
          tone={hasReadyArtifacts ? 'verified' : 'warning'}
        />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        {visibleArtifacts.map((artifact) => {
          const isReady = artifact.status === 'ready' && artifact.downloadUrl !== null;

          return (
            <article key={artifact.id} className="luxury-card flex flex-col justify-between p-6">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block rounded-full border border-[#4f6ef7]/25 bg-[#4f6ef7]/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#4f6ef7] dark:text-sky-300">
                      {(artifact.channel ?? 'rc').toUpperCase()}
                    </span>
                    <h3 className="mt-2.5 text-lg font-bold text-slate-900 dark:text-white">
                      {artifact.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {artifact.platformLabel}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      isReady
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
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

                <dl className="mt-5 space-y-2 border-y border-slate-900/[0.07] py-4 text-xs dark:border-slate-800">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Version</dt>
                    <dd className="font-mono font-medium text-slate-900 dark:text-slate-200">
                      {artifact.version}
                      {artifact.versionCode !== undefined && (
                        <span className="ml-1 text-slate-400">(code {artifact.versionCode})</span>
                      )}
                    </dd>
                  </div>
                  {artifact.architecture && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400">Architecture</dt>
                      <dd className="font-mono text-slate-900 dark:text-slate-200">
                        {artifact.architecture}
                      </dd>
                    </div>
                  )}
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

                {!compact && (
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
                )}
              </div>

              <div className="mt-6 space-y-3 border-t border-slate-900/[0.07] pt-4 dark:border-slate-800">
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {artifact.statusReason}
                </p>

                <div className="flex flex-wrap gap-2">
                  {isReady && artifact.downloadUrl ? (
                    <a
                      href={artifact.downloadUrl}
                      rel="noopener noreferrer"
                      className="btn-luxury inline-flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Download Verified Build</span>
                    </a>
                  ) : (
                    <Link
                      to="/beta"
                      className="btn-glass inline-flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Coming Soon — Notify Me</span>
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedArtifact(artifact)}
                    className="btn-glass inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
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
      <div className="luxury-card mt-8 p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#4f6ef7] dark:text-sky-400">
              <Globe className="h-4 w-4" aria-hidden="true" />
              <span>Sara Web Browser Client</span>
            </div>
            <h3 className="mt-2 font-serif text-xl font-semibold text-slate-900 dark:text-white">
              Launch Browser-Based Remote Desktop Console
            </h3>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Zero-install WebRTC console with Ed25519/HPKE device trust, pairing approval, and
              Chrome/Edge/Firefox hardware decode. Binary and hosted release links activate only
              upon final publication approval.
            </p>
          </div>
          {WEB_APP_URL ? (
            <a
              href={WEB_APP_URL}
              rel="noopener noreferrer"
              className="btn-luxury inline-flex shrink-0 items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold text-white"
            >
              <Globe className="h-4 w-4" aria-hidden="true" />
              <span>Open Sara Web Console</span>
            </a>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Browser Console — Publication Hold</span>
            </span>
          )}
        </div>
      </div>

      {/* Radix Dialog for SHA-256 + Install Steps */}
      <Dialog.Root
        open={selectedArtifact !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedArtifact(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[85vh] w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-slate-900/10 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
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
                      className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </Dialog.Close>
                </div>

                <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    SHA-256 Verification Digest
                  </p>
                  <code className="mt-1.5 block break-all font-mono text-xs text-slate-900 dark:text-sky-300">
                    {selectedArtifact.sha256}
                  </code>
                </div>

                <div className="mt-5">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Installation Instructions
                  </h4>
                  <ol className="mt-2.5 list-decimal space-y-2 pl-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {selectedArtifact.installSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>

                <div className="mt-5 flex items-start gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Verify checksums against GitHub Release manifests before installing local builds.
                  </span>
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
};
