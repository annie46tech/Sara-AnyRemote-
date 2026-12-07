import React, { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Maximize2, Monitor, Smartphone, X } from 'lucide-react';

export interface ShowcasePreviewFrameProps {
  src: string;
  alt: string;
  title?: string;
  orientation?: 'landscape' | 'portrait';
  badge?: string;
  caption?: string;
  containerClassName?: string;
}

/**
 * Aspect-matched crisp device frame for live Windows & Android captures
 * with an interactive Full-HD Lightbox viewer so tiny UI details stay readable.
 */
export const ShowcasePreviewFrame: React.FC<ShowcasePreviewFrameProps> = ({
  src,
  alt,
  title,
  orientation = 'landscape',
  badge,
  caption,
  containerClassName = 'h-60',
}) => {
  const [open, setOpen] = useState(false);
  const displayTitle = title ?? alt;
  const isPortrait = orientation === 'portrait';

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          aria-label={`Inspect ${displayTitle} in full resolution`}
          className={`sara-canvas-stage group relative flex w-full cursor-pointer items-center justify-center overflow-hidden rounded-2xl p-3 text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4f6ef7] ${containerClassName}`}
        >
          {isPortrait ? (
            <div className="flex h-full items-center gap-4">
              {/* Crisp Handheld Smartphone Mockup Cropped to Top Readable Stream Viewport */}
              <div className="relative h-full max-h-56 w-36 shrink-0 overflow-hidden rounded-[22px] border-[3px] border-slate-800 bg-slate-950 p-1 shadow-xl transition-transform duration-300 group-hover:scale-[1.03] sm:w-40 dark:border-slate-700">
                <div
                  aria-hidden="true"
                  className="mx-auto mb-1 h-1 w-10 rounded-full bg-slate-700/80"
                />
                <img
                  src={src}
                  alt={alt}
                  className="h-[calc(100%-8px)] w-full rounded-[16px] object-cover object-top"
                  loading="lazy"
                />
              </div>

              {badge && (
                <div className="hidden flex-col gap-1.5 sm:flex">
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-500/30 bg-white/95 px-2.5 py-1 font-mono text-[10px] font-bold text-emerald-700 shadow-sm dark:bg-slate-900/90 dark:text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                    {badge}
                  </span>
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Portrait Device Capture
                  </span>
                  <span className="font-mono text-[10px] text-[#4f6ef7] dark:text-sky-300">
                    Tap to inspect HD →
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="relative aspect-[20/9] w-full overflow-hidden rounded-xl border border-slate-900/15 bg-[#090d16] shadow-xl transition-transform duration-300 group-hover:scale-[1.02] dark:border-white/15">
              <img
                src={src}
                alt={alt}
                className="h-full w-full object-contain"
                loading="lazy"
              />
            </div>
          )}

          <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1.5 rounded-full border border-slate-900/15 bg-white/95 px-2.5 py-1 font-mono text-[10px] font-semibold text-slate-800 shadow-md backdrop-blur transition-transform duration-200 group-hover:scale-105 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100">
            {isPortrait ? (
              <Smartphone className="h-3 w-3 text-[#4f6ef7] dark:text-sky-400" aria-hidden="true" />
            ) : (
              <Monitor className="h-3 w-3 text-[#4f6ef7] dark:text-sky-400" aria-hidden="true" />
            )}
            <span>Inspect HD</span>
            <Maximize2 className="h-2.5 w-2.5 opacity-70" aria-hidden="true" />
          </span>
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[92vh] w-[calc(100%-2rem)] max-w-5xl -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl outline-none sm:p-6 dark:border-slate-800 dark:bg-[#0b1224]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="font-serif text-xl font-semibold text-slate-900 sm:text-2xl dark:text-white">
                {displayTitle}
              </Dialog.Title>
              {caption && (
                <Dialog.Description className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-slate-300">
                  {caption}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close
              aria-label="Close full-resolution preview"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          <div className="sara-canvas-stage mt-4 flex max-h-[72vh] items-center justify-center overflow-hidden rounded-2xl p-4">
            <img
              src={src}
              alt={alt}
              className="max-h-[66vh] w-auto max-w-full rounded-xl object-contain shadow-2xl ring-1 ring-slate-900/15 dark:ring-white/15"
            />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
