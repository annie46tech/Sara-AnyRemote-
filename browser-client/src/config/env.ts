export type BrowserEnvironment = 'localDev' | 'cloudStaging' | 'production';

export interface EndpointConfig {
  environment: BrowserEnvironment;
  apiBaseUrl: string;
  signalingWsUrl: string;
  fallbackStunUrls: string[];
}

export function getDefaultEndpointConfig(): EndpointConfig {
  const rawEnv = (import.meta.env.VITE_SARA_ENV as string | undefined)?.trim();
  const env: BrowserEnvironment =
    rawEnv === 'cloudStaging' || rawEnv === 'production' ? rawEnv : 'localDev';

  const apiBaseUrl =
    (import.meta.env.VITE_SARA_API_BASE_URL as string | undefined)?.trim() ||
    (env === 'localDev' ? 'http://127.0.0.1:8787' : '');

  const signalingWsUrl =
    (import.meta.env.VITE_SARA_SIGNALING_WS_URL as string | undefined)?.trim() ||
    (env === 'localDev' ? 'ws://127.0.0.1:8787/ws' : '');

  const stunRaw = (import.meta.env.VITE_SARA_STUN_URLS as string | undefined) ?? '';
  const fallbackStunUrls = stunRaw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  return {
    environment: env,
    apiBaseUrl,
    signalingWsUrl,
    fallbackStunUrls,
  };
}

export function validateEndpointConfig(config: EndpointConfig): string | null {
  if (!config.apiBaseUrl || !config.signalingWsUrl) {
    return 'API base URL and WebSocket signaling URL are required.';
  }
  try {
    const api = new URL(config.apiBaseUrl);
    const ws = new URL(config.signalingWsUrl);
    if (config.environment !== 'localDev') {
      if (api.protocol !== 'https:') return 'Cloud environments require https:// API URL.';
      if (ws.protocol !== 'wss:') return 'Cloud environments require wss:// WebSocket signaling URL.';
    }
    return null;
  } catch {
    return 'Invalid URL format.';
  }
}
