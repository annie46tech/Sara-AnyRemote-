import { useEffect, useState } from 'react';

export interface WebGLCapabilities {
  supported: boolean;
  rendererLabel: string | null;
  contextLost: boolean;
}

export function detectWebGLSupport(): WebGLCapabilities {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { supported: false, rendererLabel: null, contextLost: false };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2', { powerPreference: 'high-performance' }) as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);

    if (!gl) {
      return { supported: false, rendererLabel: null, contextLost: false };
    }

    let rendererLabel: string | null = null;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const raw = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
        if (typeof raw === 'string') rendererLabel = raw;
      }
    } catch {
      // Ignore blocked debug renderer info in privacy browsers
    }

    // Release probe context immediately so we do not leak GPU handles
    try {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // Ignore extension errors
    }

    return { supported: true, rendererLabel, contextLost: false };
  } catch {
    return { supported: false, rendererLabel: null, contextLost: false };
  }
}

export function useWebGLSupport(): WebGLCapabilities & { markContextLost: () => void } {
  const [caps, setCaps] = useState<WebGLCapabilities>(() => detectWebGLSupport());

  useEffect(() => {
    setCaps(detectWebGLSupport());
  }, []);

  const markContextLost = () => {
    setCaps((prev) => ({ ...prev, contextLost: true, supported: false }));
  };

  return { ...caps, markContextLost };
}
