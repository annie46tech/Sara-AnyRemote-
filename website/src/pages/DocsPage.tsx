import React from 'react';
import * as Accordion from '@radix-ui/react-accordion';
import { BookOpen, ChevronDown } from 'lucide-react';

const DOC_TOPICS = [
  {
    id: 'getting-started',
    title: '1. Getting Started (Windows Host + Android Client)',
    paragraphs: [
      'Start the AnyRemote Windows Host Tray App on your Windows 10/11 PC. When prompted by Windows Defender Firewall on your home/private Wi-Fi network, allow inbound local UDP/TCP traffic so WebRTC and mDNS can respond.',
      'Open the AnyRemote Android app on the same Wi-Fi network. Either select the automatically discovered host card or tap Pair PC and scan the QR code shown by the Windows tray utility.',
    ],
    code: 'Host Identity & Tray Pairing -> QR Code (Ed25519 + HPKE) -> Connect over LAN WebRTC',
  },
  {
    id: 'requirements',
    title: '2. System Requirements & Hardware Video Encoding',
    paragraphs: [
      'Windows Host requires Windows 10 Version 2004 (Build 19041) or Windows 11 (x64) with DirectX 11 display drivers. Hardware H.264 encoding utilizes AMD AMF, NVIDIA NVENC, or Intel Quick Sync via Media Foundation, with a software H.264 fallback.',
      'Android Client supports Android 7.0 (API 24) and newer with hardware H.264 MediaCodec decode.',
    ],
    code: 'Target LAN Video Profile: H.264 Constrained Baseline, 1080p adaptive resolution, ordered binary DataChannel',
  },
  {
    id: 'checksums',
    title: '3. Verifying Release Checksums Before Installing',
    paragraphs: [
      'Always verify the SHA-256 digest shown on the Downloads page before executing an installer package downloaded from the public distribution channel.',
    ],
    code: 'Get-FileHash .\\AnyRemote-Host-Setup-0.2.0-beta.1.exe -Algorithm SHA256',
  },
  {
    id: 'troubleshooting',
    title: '4. LAN Discovery & Firewall Troubleshooting',
    paragraphs: [
      'If your phone cannot see your PC under Discovered Hosts: (a) ensure both devices share the same private Wi-Fi subnet without AP client isolation enabled, (b) ensure Windows network profile is set to Private rather than Public, and (c) inspect AnyRemote tray diagnostic logs for mDNS or ICE candidate failures.',
    ],
    code: 'Checklist: Private Wi-Fi Profile | No AP Isolation | UDP ephemeral ports open on LAN',
  },
];

export const DocsPage: React.FC = () => {
  return (
    <div className="section-shell py-14 lg:py-20">
      <div className="max-w-3xl">
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>Documentation</span>
        </div>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          Setup, Requirements &amp; Troubleshooting Guide
        </h1>
        <p className="mt-3 text-slate-600 dark:text-slate-400">
          Practical reference for installing, pairing, verifying, and operating AnyRemote in Phase 1
          LAN Beta.
        </p>
      </div>

      <Accordion.Root
        type="multiple"
        defaultValue={['getting-started', 'checksums']}
        className="mt-10 space-y-4"
      >
        {DOC_TOPICS.map((topic) => (
          <Accordion.Item
            key={topic.id}
            value={topic.id}
            className="surface-card overflow-hidden p-0"
          >
            <Accordion.Header>
              <Accordion.Trigger className="group flex w-full items-center justify-between gap-4 px-6 py-5 text-left text-base font-semibold text-slate-900 hover:bg-slate-50 dark:text-white dark:hover:bg-slate-900">
                <span>{topic.title}</span>
                <ChevronDown
                  className="h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 group-data-[state=open]:rotate-180"
                  aria-hidden="true"
                />
              </Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Content className="border-t border-slate-200 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:text-slate-300">
              <div className="space-y-3">
                {topic.paragraphs.map((p) => (
                  <p key={p}>{p}</p>
                ))}
                <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-sky-300 dark:border-slate-800">
                  <code>{topic.code}</code>
                </pre>
              </div>
            </Accordion.Content>
          </Accordion.Item>
        ))}
      </Accordion.Root>
    </div>
  );
};
