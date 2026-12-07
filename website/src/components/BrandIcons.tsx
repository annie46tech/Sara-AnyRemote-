import React from 'react';

export type BrandIconKind =
  | 'x'
  | 'instagram'
  | 'linkedin'
  | 'email'
  | 'github'
  | 'portfolio'
  | 'annie'
  | 'chrome'
  | 'calendar';

export const BrandLogoIcon: React.FC<{ kind: BrandIconKind; className?: string }> = ({
  kind,
  className = 'h-4 w-4 shrink-0',
}) => {
  switch (kind) {
    case 'x':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={`${className} text-slate-900 dark:text-white`}>
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <defs>
            <linearGradient id="ig-brand" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F58529" />
              <stop offset="45%" stopColor="#DD2A7B" />
              <stop offset="100%" stopColor="#8134AF" />
            </linearGradient>
          </defs>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" stroke="url(#ig-brand)" strokeWidth="2.1" />
          <circle cx="12" cy="12" r="4.2" stroke="url(#ig-brand)" strokeWidth="2.1" />
          <circle cx="17.3" cy="6.7" r="1.2" fill="url(#ig-brand)" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <rect x="2" y="2" width="20" height="20" rx="4.5" fill="#0A66C2" />
          <path
            d="M7.5 10.2V17M7.5 7.1V7.3M11.3 17V10.2M11.3 12.2C11.3 10.9 12.4 10 13.8 10C15.3 10 16.5 11.1 16.5 12.9V17"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'email':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <rect x="2.5" y="4.5" width="19" height="15" rx="3.2" fill="#4F6EF7" fillOpacity="0.14" stroke="#4F6EF7" strokeWidth="1.9" />
          <path d="M4 6.5L12 12.8L20 6.5" stroke="#4F6EF7" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'github':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={`${className} text-slate-900 dark:text-white`}>
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
          />
        </svg>
      );
    case 'portfolio':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="9.5" fill="#7C3AED" fillOpacity="0.14" stroke="#7C3AED" strokeWidth="1.9" />
          <path d="M12 2.8C14.6 5.6 14.6 18.4 12 21.2M12 2.8C9.4 5.6 9.4 18.4 12 21.2M3.2 12H20.8" stroke="#7C3AED" strokeWidth="1.7" />
        </svg>
      );
    case 'annie':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <rect x="2" y="2" width="20" height="20" rx="6" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.6" />
          <path d="M12 6.5L16.8 17.5H14.5L13.5 15H10.5L9.5 17.5H7.2L12 6.5ZM11.2 13H12.8L12 10.7L11.2 13Z" fill="#38BDF8" />
        </svg>
      );
    case 'chrome':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="9.5" stroke="#4285F4" strokeWidth="2" />
          <circle cx="12" cy="12" r="4" fill="#4285F4" />
          <path d="M12 8H20.6M8.5 14L4.2 6.6M15.5 14L11.2 21.4" stroke="#34A853" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'calendar':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <rect x="3" y="4.5" width="18" height="16.5" rx="3.5" fill="#F59E0B" fillOpacity="0.16" stroke="#D97706" strokeWidth="1.9" />
          <path d="M3 9.5H21M8 3V6M16 3V6" stroke="#D97706" strokeWidth="1.9" strokeLinecap="round" />
          <circle cx="12" cy="14.8" r="2.2" fill="#D97706" />
        </svg>
      );
  }
};
