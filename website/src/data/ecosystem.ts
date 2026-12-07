export interface EcosystemLink {
  label: string;
  description: string;
  href: string;
  kind: 'web' | 'extension' | 'social' | 'email' | 'github';
}

export const SARA_FULL_NAME = 'Smart Autonomous Reasoning Agent';

export const JASKI_PROJECTS: EcosystemLink[] = [
  {
    label: 'Annie AI',
    description: 'Autonomous Desktop Intelligence Companion for Windows',
    href: 'https://annie-ai-seven.vercel.app/',
    kind: 'web',
  },
  {
    label: 'Chrome Extension',
    description: 'Browser productivity & assistant tooling on Chrome Web Store',
    href: 'https://chromewebstore.google.com/detail/mkokfgjngpbjagjepbcbcgdghepihdkg',
    kind: 'extension',
  },
  {
    label: 'Startup Audience Platform',
    description: 'Live founder discovery & audience validation hub',
    href: 'https://annie-adffc.web.app/',
    kind: 'web',
  },
  {
    label: 'Vedic & Cultural Calendar',
    description: 'Interactive Panchang & Kashmiri cultural heritage calendar',
    href: 'https://kashmiri-calendar.vercel.app/',
    kind: 'web',
  },
];

export const FOUNDER_PROFILE = {
  name: 'Ishan Jotshi',
  role: 'Founder & Systems Architect · JASKI',
  bio: 'Building zero-trust systems software, local AI companions, and real-time remote computing engines — including SARA (Smart Autonomous Reasoning Agent) and AnyRemote.',
  githubRepoUrl: 'https://github.com/annie46tech/Sara-AnyRemote-',
  links: [
    {
      label: 'X (Twitter)',
      description: '@IshanJotshi_',
      href: 'https://x.com/IshanJotshi_',
      kind: 'social' as const,
    },
    {
      label: 'Instagram',
      description: '@ishan.jotshi_',
      href: 'https://www.instagram.com/ishan.jotshi_',
      kind: 'social' as const,
    },
    {
      label: 'LinkedIn',
      description: 'in/ishanjotshi',
      href: 'https://www.linkedin.com/in/ishanjotshi',
      kind: 'social' as const,
    },
    {
      label: 'Email Founder',
      description: 'anniebusiness46@gmail.com',
      href: 'mailto:anniebusiness46@gmail.com',
      kind: 'email' as const,
    },
  ],
};
