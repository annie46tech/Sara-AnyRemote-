import React from 'react';
import { CheckCircle2, Info } from 'lucide-react';
import { isDevelopmentMode } from '../api/betaApi';

interface StatusBannerProps {
  title: string;
  description: string;
  showDevModeSuffix?: boolean;
  tone?: 'warning' | 'verified';
}

export const StatusBanner: React.FC<StatusBannerProps> = ({
  title,
  description,
  showDevModeSuffix = true,
  tone = 'warning',
}) => {
  const devMode = isDevelopmentMode();
  const isVerified = tone === 'verified';

  return (
    <div
      role="status"
      className={
        isVerified
          ? 'flex items-start gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-sm text-emerald-950 dark:text-emerald-200'
          : 'flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200'
      }
    >
      {isVerified ? (
        <CheckCircle2
          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
          aria-hidden="true"
        />
      ) : (
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      )}
      <div>
        <p className="font-semibold">
          {title}
          {showDevModeSuffix && devMode ? ' — Development Mode (No Live Backend Yet)' : ''}
        </p>
        <p className="mt-1 text-xs leading-relaxed opacity-90">{description}</p>
      </div>
    </div>
  );
};
