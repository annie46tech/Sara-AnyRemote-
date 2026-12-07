import React, { createContext, useContext, useEffect, useState } from 'react';

interface MotionContextValue {
  prefersReducedMotion: boolean;
  userReducedMotion: boolean;
  effectiveReducedMotion: boolean;
  toggleReducedMotion: () => void;
}

const STORAGE_KEY = 'sara_reduced_motion';

const MotionContext = createContext<MotionContextValue | undefined>(undefined);

function readOsReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function readStoredUserReduced(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export const MotionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => readOsReducedMotion());
  const [userReducedMotion, setUserReducedMotion] = useState<boolean>(() => readStoredUserReduced());

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setPrefersReducedMotion(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  const toggleReducedMotion = () => {
    setUserReducedMotion((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const effectiveReducedMotion = prefersReducedMotion || userReducedMotion;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.reducedMotion = effectiveReducedMotion ? 'true' : 'false';
  }, [effectiveReducedMotion]);

  return (
    <MotionContext.Provider
      value={{
        prefersReducedMotion,
        userReducedMotion,
        effectiveReducedMotion,
        toggleReducedMotion,
      }}
    >
      {children}
    </MotionContext.Provider>
  );
};

export function useMotionPreferences(): MotionContextValue {
  const ctx = useContext(MotionContext);
  if (!ctx) {
    return {
      prefersReducedMotion: false,
      userReducedMotion: false,
      effectiveReducedMotion: false,
      toggleReducedMotion: () => {},
    };
  }
  return ctx;
}
