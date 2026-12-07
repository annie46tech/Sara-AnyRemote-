import type { BrandIconKind } from '../components/BrandIcons';

export interface EcosystemLink {
  label: string;
  description: string;
  href: string;
  icon: BrandIconKind;
}

export const SARA_FULL_NAME = 'Smart Autonomous Reasoning Agent';

export const JASKI_PROJECTS: EcosystemLink[] = [
  {
    label: 'Annie AI',
    description: 'Autonomous Desktop Intelligence Companion for Windows',
    href: 'https://annie-ai-seven.vercel.app/',
    icon: 'annie',
  },
  {
    label: 'Chrome Extension',
    description: 'Browser productivity & assistant tooling on Chrome Web Store',
    href: 'https://chromewebstore.google.com/detail/mkokfgjngpbjagjepbcbcgdghepihdkg',
    icon: 'chrome',
  },
  {
    label: 'Vedic & Cultural Calendar',
    description: 'Interactive Panchang & Kashmiri cultural heritage calendar',
    href: 'https://kashmiri-calendar.vercel.app/',
    icon: 'calendar',
  },
];

export const FOUNDER_PROFILE = {
  name: 'Ishan Jotshi',
  role: 'Founder & Systems Architect · JASKI',
  photoUrl: '/ishan-photo.jpg',
  portfolioUrl: 'https://ishan-jotshi.vercel.app/',
  bio: 'Building zero-trust systems software, local AI companions, and real-time remote computing engines — including SARA (Smart Autonomous Reasoning Agent) and AnyRemote.',
  githubRepoUrl: 'https://github.com/annie46tech/Sara-AnyRemote-',
  links: [
    {
      label: 'Portfolio',
      description: 'ishan-jotshi.vercel.app',
      href: 'https://ishan-jotshi.vercel.app/',
      icon: 'portfolio' as const,
    },
    {
      label: 'X (Twitter)',
      description: '@IshanJotshi_',
      href: 'https://x.com/IshanJotshi_',
      icon: 'x' as const,
    },
    {
      label: 'Instagram',
      description: '@ishan.jotshi_',
      href: 'https://www.instagram.com/ishan.jotshi_',
      icon: 'instagram' as const,
    },
    {
      label: 'LinkedIn',
      description: 'in/ishanjotshi',
      href: 'https://www.linkedin.com/in/ishanjotshi',
      icon: 'linkedin' as const,
    },
    {
      label: 'Email Founder',
      description: 'anniebusiness46@gmail.com',
      href: 'mailto:anniebusiness46@gmail.com',
      icon: 'email' as const,
    },
  ] satisfies EcosystemLink[],
};
