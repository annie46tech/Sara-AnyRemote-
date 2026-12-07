import { useEffect, useState } from 'react';
import {
  RELEASE_ARTIFACTS,
  type ReleaseArtifact,
  type ReleaseChannel,
  type ReleaseChannelMeta,
  type ReleaseManifest,
} from '../data/releases';

const FALLBACK_CHANNELS: Record<ReleaseChannel, ReleaseChannelMeta> = {
  beta: {
    label: 'Private Beta Archive',
    description: 'Initial local-pilot beta milestone preserved for regression comparison.',
  },
  rc: {
    label: 'Release Candidate (0.2.0-rc.2)',
    description:
      'Verified offline release candidate with SHA-256 verification and physical Android 16 (SM-A166P) USB-ADB sign-off.',
  },
  stable: {
    label: 'Stable Public Release',
    description: 'Public channel opens only after Authenticode signing and TURN approval.',
  },
};

const FALLBACK_MANIFEST: ReleaseManifest = {
  product: 'Sara (AnyRemote)',
  manifestVersion: 1,
  defaultChannel: 'rc',
  githubReleasesBaseUrl: 'https://github.com/anyremote/sara-anyremote/releases',
  generatedAtUtc: '2026-12-07T10:30:00Z',
  channels: FALLBACK_CHANNELS,
  artifacts: RELEASE_ARTIFACTS.map((item) => ({
    ...item,
    channel: item.channel ?? 'rc',
  })),
};

export function sanitizeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function normalizeManifest(raw: unknown): ReleaseManifest {
  if (!raw || typeof raw !== 'object') return FALLBACK_MANIFEST;
  const candidate = raw as Partial<ReleaseManifest>;
  if (!Array.isArray(candidate.artifacts) || candidate.artifacts.length === 0) {
    return FALLBACK_MANIFEST;
  }

  const artifacts: ReleaseArtifact[] = candidate.artifacts.map((art) => {
    const safeUrl = sanitizeExternalUrl(art.downloadUrl);
    return {
      ...art,
      channel: art.channel ?? 'rc',
      downloadUrl: safeUrl,
      status: safeUrl && art.status === 'ready' ? 'ready' : 'coming_soon',
    };
  });

  return {
    product: typeof candidate.product === 'string' ? candidate.product : FALLBACK_MANIFEST.product,
    manifestVersion: typeof candidate.manifestVersion === 'number' ? candidate.manifestVersion : 1,
    defaultChannel:
      candidate.defaultChannel === 'beta' ||
      candidate.defaultChannel === 'rc' ||
      candidate.defaultChannel === 'stable'
        ? candidate.defaultChannel
        : 'rc',
    githubReleasesBaseUrl: sanitizeExternalUrl(candidate.githubReleasesBaseUrl) ?? undefined,
    generatedAtUtc:
      typeof candidate.generatedAtUtc === 'string'
        ? candidate.generatedAtUtc
        : FALLBACK_MANIFEST.generatedAtUtc,
    channels: candidate.channels ?? FALLBACK_CHANNELS,
    artifacts,
  };
}

export interface UseReleaseManifestResult {
  manifest: ReleaseManifest;
  loading: boolean;
  source: 'manifest' | 'fallback';
}

export function useReleaseManifest(): UseReleaseManifestResult {
  const [manifest, setManifest] = useState<ReleaseManifest>(FALLBACK_MANIFEST);
  const [source, setSource] = useState<'manifest' | 'fallback'>('fallback');
  const loading = false;

  useEffect(() => {
    let cancelled = false;
    const manifestUrl =
      (import.meta.env.VITE_RELEASE_MANIFEST_URL as string | undefined)?.trim() ||
      '/manifest/releases.json';

    if (typeof fetch !== 'function' || (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))) {
      return undefined;
    }

    fetch(manifestUrl, { headers: { Accept: 'application/json' } })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: unknown) => {
        if (cancelled) return;
        setManifest(normalizeManifest(json));
        setSource('manifest');
      })
      .catch(() => {
        // Fallback manifest already active
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { manifest, loading, source };
}
