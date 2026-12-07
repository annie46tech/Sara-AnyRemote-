import React from 'react';
import * as Accordion from '@radix-ui/react-accordion';
import { BookOpen, ChevronDown } from 'lucide-react';

const DOC_TOPICS = [
  {
    id: 'getting-started',
    title: '1. What Sara Is & Windows / Android Installation',
    paragraphs: [
      'Sara (AnyRemote) lets you securely view and control your Windows 10/11 PC from your Android phone or a supported desktop web browser (Google Chrome, Microsoft Edge, or Mozilla Firefox).',
      'On Windows, install AnyRemote Host and allow network access on your Private Wi-Fi profile when Windows Defender Firewall prompts. On Android, install the signed APK from a verified source and grant Camera permission only if scanning QR codes.',
    ],
    code: 'Windows 10/11 Host <-> Ed25519 + HPKE Pairing <-> Android / Chrome / Edge / Firefox',
  },
  {
    id: 'browser-login',
    title: '2. Browser Console Access, Account Login & Device Pairing',
    paragraphs: [
      'Open the Sara Browser Console in Chrome, Edge, or Firefox, register or sign in with your email and password (10+ characters), and visit Pair Device.',
      'Paste the Windows Host pairing URI (or scan the tray QR code on Android), verify the Ed25519 host signature, and compare the 6-digit Short Authentication String (SAS) on both screens before approving.',
    ],
    code: 'Verify Ed25519 Host Signature -> Confirm Matching 6-Digit SAS -> Approve Trust Link',
  },
  {
    id: 'sessions-safety',
    title: '3. Starting, Ending Safely & Connection Troubleshooting',
    paragraphs: [
      'Select your trusted PC from Home/Dashboard and click Connect. Video frames render over encrypted WebRTC DTLS-SRTP (~1-4s initial setup). Always click Disconnect when done; closing or refreshing the browser tab automatically calls ReleaseAllInputs() so no modifier keys remain stuck.',
      'If your PC is not visible on Wi-Fi: ensure both devices are on the same Private subnet without AP isolation. If a browser shows an RTCPeerConnection unavailable notice (such as Windows Cairo WebKit), switch to Chrome, Edge, or Firefox.',
    ],
    code: 'Always Disconnect cleanly | Private Wi-Fi Profile | Chrome / Edge / Firefox WebRTC',
  },
  {
    id: 'checksums',
    title: '4. Verifying Release Checksums & Security / Privacy Limits',
    paragraphs: [
      'Always verify the SHA-256 digest before installing. Beta Windows RC binaries are currently unsigned (Authenticode: NotSigned) and withheld from public downloads until commercial signing completes.',
      'Desktop video and mouse/keyboard inputs flow end-to-end inside DTLS-SRTP between paired devices. Beta limits: system audio forwarding is disabled in 0.2.0-rc.2, and same-subnet Wi-Fi physical Android video validation is pending (USB-ADB pairing, DTLS-SRTP & lifecycle verified on Android 16).',
    ],
    code: 'Get-FileHash .\\AnyRemote-Host-Setup-0.2.0-rc.2.exe -Algorithm SHA256',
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
          Step-by-step guide for installing, pairing, verifying SAS codes, troubleshooting, and
          safely disconnecting Sara (AnyRemote) 0.2.0-rc.2.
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
                <pre className="mt-4 overflow-x-auto rounded-lg border border-indigo-200/80 bg-indigo-50/75 p-3 font-mono text-xs text-indigo-900 dark:border-slate-800 dark:bg-slate-950 dark:text-sky-300">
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
