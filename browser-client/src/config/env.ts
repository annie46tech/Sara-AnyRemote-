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

export function isPrivateOrLoopbackHost(host: string): boolean {
  const lower = host.trim().toLowerCase();
  if (lower === 'localhost' || lower === '127.0.0.1' || lower === '::1' || lower.endsWith('.local')) {
    return true;
  }
  const parts = lower.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  if (parts[0] === 10 || parts[0] === 127) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  if (parts[0] === 169 && parts[1] === 254) return true;
  if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  return false;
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
    } else {
      if (api.protocol !== 'https:' && (api.protocol !== 'http:' || !isPrivateOrLoopbackHost(api.hostname))) {
        return 'Plaintext http:// API URL is allowed only for loopback or private LAN addresses.';
      }
      if (ws.protocol !== 'wss:' && (ws.protocol !== 'ws:' || !isPrivateOrLoopbackHost(ws.hostname))) {
        return 'Plaintext ws:// signaling URL is allowed only for loopback or private LAN addresses.';
      }
    }
    return null;
  } catch {
    return 'Invalid URL format.';
  }
}
