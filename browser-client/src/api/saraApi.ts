export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  role: string;
}

export interface AuthResponse {
  user: UserProfile;
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}

export interface RegisteredDevice {
  deviceId: string;
  ownerUserId: string | null;
  deviceName: string;
  platform: 'windows' | 'android' | 'ios' | 'web' | 'mobile';
  ed25519PubB64u: string;
  x25519PubB64u: string;
  appVersion: string | null;
  lastSeenAt: string | null;
  createdAt: string;
  revokedAt: string | null;
  online: boolean;
}

export interface TrustLinkRecord {
  id: string;
  hostDeviceId: string;
  clientDeviceId: string;
  allowClipboard: boolean;
  requireConfirmation: boolean;
  approvedAt: string;
}

export interface PairingRecord {
  id: string;
  hostDeviceId: string;
  clientDeviceId: string;
  allowClipboard: boolean;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  expiresAt: string;
  createdAt: string;
  decidedAt: string | null;
}

export interface SessionMetadata {
  sessionId: string;
  hostDeviceId: string;
  clientDeviceId: string;
  state: 'requested' | 'active' | 'rejected' | 'terminated' | 'timed_out';
  pathKind: string;
  startedAt: string;
  endedAt: string | null;
  endReason: string | null;
}

export interface IceServerDescriptor {
  urls: string[];
  username?: string;
  credential?: string;
}

export interface IceConfigResponse {
  mode: 'disabled' | 'stun_only' | 'turn_ephemeral';
  wanEnabled: boolean;
  turnEnabled: boolean;
  tlsRelayConfigured: boolean;
  ttlSeconds: number;
  expiresAtUnix: number | null;
  iceServers: IceServerDescriptor[];
  notice: string;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
}

async function requestJson<T>(
  baseUrl: string,
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {}
): Promise<T> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const res = await fetch(`${cleanBase}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: { code?: string; message?: string };
  };

  if (!res.ok) {
    throw new ApiError(
      res.status,
      data.error?.code ?? `HTTP_${res.status}`,
      data.error?.message ?? `Request failed (${res.status}).`
    );
  }

  return data as T;
}

export const saraApi = {
  register(
    baseUrl: string,
    payload: { email: string; password: string; displayName: string; inviteCode?: string }
  ) {
    return requestJson<AuthResponse>(baseUrl, '/api/v1/auth/register', {
      method: 'POST',
      body: payload,
    });
  },
  login(baseUrl: string, payload: { email: string; password: string }) {
    return requestJson<AuthResponse>(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      body: payload,
    });
  },
  refresh(baseUrl: string, refreshToken: string) {
    return requestJson<{ accessToken: string; refreshToken: string; expiresInSeconds: number }>(
      baseUrl,
      '/api/v1/auth/refresh',
      { method: 'POST', body: { refreshToken } }
    );
  },
  logout(baseUrl: string, refreshToken: string) {
    return requestJson<{ ok: boolean }>(baseUrl, '/api/v1/auth/logout', {
      method: 'POST',
      body: { refreshToken },
    });
  },
  me(baseUrl: string, token: string) {
    return requestJson<{ user: UserProfile; sessionExpiresAtUnix: number }>(
      baseUrl,
      '/api/v1/auth/me',
      { token }
    );
  },
  registerDevice(
    baseUrl: string,
    token: string,
    payload: {
      deviceId: string;
      deviceName: string;
      platform: 'web';
      ed25519Pub: string;
      x25519Pub: string;
      appVersion: string;
    }
  ) {
    return requestJson<{ device: RegisteredDevice }>(baseUrl, '/api/v1/devices', {
      method: 'POST',
      token,
      body: payload,
    });
  },
  listDevices(baseUrl: string, token: string) {
    return requestJson<{ devices: RegisteredDevice[] }>(baseUrl, '/api/v1/devices', { token });
  },
  revokeDevice(baseUrl: string, token: string, deviceId: string, reason: string) {
    return requestJson<{ ok: boolean }>(
      baseUrl,
      `/api/v1/devices/${encodeURIComponent(deviceId)}/revoke`,
      { method: 'POST', token, body: { reason } }
    );
  },
  listTrustLinks(baseUrl: string, token: string) {
    return requestJson<{ trustLinks: TrustLinkRecord[] }>(baseUrl, '/api/v1/trust-links', {
      token,
    });
  },
  revokeTrustLink(
    baseUrl: string,
    token: string,
    hostDeviceId: string,
    clientDeviceId: string
  ) {
    return requestJson<{ ok: boolean }>(baseUrl, '/api/v1/trust-links/revoke', {
      method: 'POST',
      token,
      body: { hostDeviceId, clientDeviceId },
    });
  },
  createPairing(
    baseUrl: string,
    token: string,
    payload: { hostDeviceId: string; clientDeviceId: string; allowClipboard: boolean }
  ) {
    return requestJson<{ pairing: PairingRecord }>(baseUrl, '/api/v1/pairings', {
      method: 'POST',
      token,
      body: payload,
    });
  },
  respondPairing(baseUrl: string, token: string, pairingId: string, approved: boolean) {
    return requestJson<{ pairing: PairingRecord }>(
      baseUrl,
      `/api/v1/pairings/${encodeURIComponent(pairingId)}/respond`,
      { method: 'POST', token, body: { approved } }
    );
  },
  listSessions(baseUrl: string, token: string) {
    return requestJson<{ sessions: SessionMetadata[] }>(baseUrl, '/api/v1/sessions', { token });
  },
  terminateSession(baseUrl: string, token: string, sessionId: string) {
    return requestJson<{ session: SessionMetadata }>(
      baseUrl,
      `/api/v1/sessions/${encodeURIComponent(sessionId)}/terminate`,
      { method: 'POST', token, body: {} }
    );
  },
  getIceConfig(baseUrl: string, token: string) {
    return requestJson<IceConfigResponse>(baseUrl, '/api/v1/ice-config', { token });
  },
};
