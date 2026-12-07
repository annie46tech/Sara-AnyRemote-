import React, { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useMotionPreferences } from '../../context/MotionContext';
import { useWebGLSupport } from '../../hooks/useWebGLSupport';

const LazyR3FCanvas = lazy(() => import('./R3FCanvasInner'));

interface ErrorBoundaryProps {
  onError: () => void;
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export interface SceneCanvasProps {
  fallback: React.ReactNode;
  cameraPosition?: [number, number, number];
  fov?: number;
  className?: string;
  ariaLabel: string;
  children: React.ReactNode;
}

export const SceneCanvas: React.FC<SceneCanvasProps> = ({
  fallback,
  cameraPosition = [0, 0.35, 6.2],
  fov = 42,
  className = 'h-full w-full',
  ariaLabel,
  children,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { supported, markContextLost } = useWebGLSupport();
  const { effectiveReducedMotion } = useMotionPreferences();
  const [inView, setInView] = useState(true);
  const [renderFailed, setRenderFailed] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]) {
          setInView(entries[0].isIntersecting);
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (!supported || renderFailed) {
    return (
      <div ref={containerRef} className={className} role="region" aria-label={ariaLabel}>
        {fallback}
      </div>
    );
  }

  return (
    <div ref={containerRef} className={className} role="img" aria-label={ariaLabel}>
      <CanvasErrorBoundary onError={() => setRenderFailed(true)} fallback={fallback}>
        <Suspense fallback={fallback}>
          <LazyR3FCanvas
            cameraPosition={cameraPosition}
            fov={fov}
            frameloop={inView && !effectiveReducedMotion ? 'always' : 'demand'}
            onContextLost={() => {
              markContextLost();
              setRenderFailed(true);
            }}
          >
            {children}
          </LazyR3FCanvas>
        </Suspense>
      </CanvasErrorBoundary>
    </div>
  );
};
