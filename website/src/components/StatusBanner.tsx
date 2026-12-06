import React from 'react';
import { Info } from 'lucide-react';
import { isDevelopmentMode } from '../api/betaApi';

interface StatusBannerProps {
  title: string;
  description: string;
}

export const StatusBanner: React.FC<StatusBannerProps> = ({ title, description }) => {
  const devMode = isDevelopmentMode();

  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      <div>
        <p className="font-semibold">
          {title}
          {devMode ? ' — Development Mode (No Live Backend Yet)' : ''}
        </p>
        <p className="mt-1 text-xs leading-relaxed opacity-90">{description}</p>
      </div>
    </div>
  );
};
