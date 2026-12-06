import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  getDefaultEndpointConfig,
  validateEndpointConfig,
  type EndpointConfig,
} from '../config/env';
import {
  clearBrowserIdentityStore,
  loadOrCreateBrowserIdentity,
  type BrowserDeviceIdentity,
} from '../crypto/identity';
import { saraApi, type UserProfile } from '../api/saraApi';

export interface BrowserSettings {
  preferredResolution: '1080p' | '720p';
  preferredFps: 60 | 30;
  pointerMode: 'direct' | 'touchpad';
  allowClipboardPrompt: boolean;
  lockFullscreenKeys: boolean;
}

const DEFAULT_SETTINGS: BrowserSettings = {
  preferredResolution: '1080p',
  preferredFps: 60,
  pointerMode: 'direct',
  allowClipboardPrompt: false,
  lockFullscreenKeys: true,
};

interface AuthContextValue {
  user: UserProfile | null;
  accessToken: string | null;
  expiresAtMs: number | null;
  identity: BrowserDeviceIdentity | null;
  endpoints: EndpointConfig;
  settings: BrowserSettings;
  authError: string | null;
  setEndpoints: (next: EndpointConfig) => string | null;
  updateSettings: (patch: Partial<BrowserSettings>) => void;
  login: (email: string, password: string) => Promise<void>;
  registerAccount: (
    email: string,
    password: string,
    displayName: string,
    inviteCode?: string
  ) => Promise<void>;
  refreshSession: () => Promise<boolean>;
  logout: () => Promise<void>;
  resetBrowserIdentity: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Strictly memory-only tokens: never written to localStorage or sessionStorage
  const [user, setUser] = useState<UserProfile | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [expiresAtMs, setExpiresAtMs] = useState<number | null>(null);
  const [identity, setIdentity] = useState<BrowserDeviceIdentity | null>(null);
  const [endpoints, setEndpointsState] = useState<EndpointConfig>(() => getDefaultEndpointConfig());
  const endpointsRef = useRef<EndpointConfig>(endpoints);
  const [settings, setSettings] = useState<BrowserSettings>(DEFAULT_SETTINGS);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadOrCreateBrowserIdentity().then((id) => {
      if (active) setIdentity(id);
    });
    return () => {
      active = false;
    };
  }, []);

  const ensureBrowserDeviceRegistered = useCallback(
    async (baseUrl: string, token: string, id: BrowserDeviceIdentity) => {
      await saraApi.registerDevice(baseUrl, token, {
        deviceId: id.deviceId,
        deviceName: 'Sara Web Browser',
        platform: 'web',
        ed25519Pub: id.ed25519PubB64Url,
        x25519Pub: id.x25519PubB64Url,
        appVersion: '0.2.0-rc.1',
      });
    },
    []
  );

  const applySession = useCallback(
    async (res: {
      user: UserProfile;
      accessToken: string;
      refreshToken: string;
      expiresInSeconds: number;
    }) => {
      setUser(res.user);
      setAccessToken(res.accessToken);
      setRefreshToken(res.refreshToken);
      setExpiresAtMs(Date.now() + res.expiresInSeconds * 1000);
      setAuthError(null);

      const activeIdentity = identity ?? (await loadOrCreateBrowserIdentity());
      if (!identity) setIdentity(activeIdentity);
      try {
        await ensureBrowserDeviceRegistered(
          endpointsRef.current.apiBaseUrl,
          res.accessToken,
          activeIdentity
        );
      } catch {
        // Non-fatal if server device already registered or temporarily unreachable in test
      }
    },
    [ensureBrowserDeviceRegistered, identity]
  );

  const login = useCallback(
    async (email: string, password: string) => {
      setAuthError(null);
      const res = await saraApi.login(endpointsRef.current.apiBaseUrl, { email, password });
      await applySession(res);
    },
    [applySession]
  );

  const registerAccount = useCallback(
    async (email: string, password: string, displayName: string, inviteCode?: string) => {
      setAuthError(null);
      const res = await saraApi.register(endpointsRef.current.apiBaseUrl, {
        email,
        password,
        displayName,
        ...(inviteCode?.trim() ? { inviteCode: inviteCode.trim() } : {}),
      });
      await applySession(res);
    },
    [applySession]
  );

  const refreshSession = useCallback(async (): Promise<boolean> => {
    if (!refreshToken) return false;
    try {
      const res = await saraApi.refresh(endpointsRef.current.apiBaseUrl, refreshToken);
      setAccessToken(res.accessToken);
      setRefreshToken(res.refreshToken);
      setExpiresAtMs(Date.now() + res.expiresInSeconds * 1000);
      return true;
    } catch {
      setUser(null);
      setAccessToken(null);
      setRefreshToken(null);
      setExpiresAtMs(null);
      setAuthError('Your session expired. Sign in again to continue.');
      return false;
    }
  }, [refreshToken]);

  const logout = useCallback(async () => {
    const rt = refreshToken;
    setUser(null);
    setAccessToken(null);
    setRefreshToken(null);
    setExpiresAtMs(null);
    setAuthError(null);
    if (rt) {
      try {
        await saraApi.logout(endpointsRef.current.apiBaseUrl, rt);
      } catch {
        // Best-effort revocation
      }
    }
  }, [refreshToken]);

  // Proactively refresh JWT 30s before expiration (or at 80% TTL for short-lived test tokens)
  useEffect(() => {
    if (!expiresAtMs) return;
    const ttlMs = Math.max(0, expiresAtMs - Date.now());
    const refreshDelayMs = ttlMs > 45_000 ? ttlMs - 30_000 : Math.max(500, Math.floor(ttlMs * 0.8));
    const timer = window.setTimeout(() => {
      void refreshSession();
    }, refreshDelayMs);
    return () => window.clearTimeout(timer);
  }, [expiresAtMs, refreshSession]);

  const setEndpoints = (next: EndpointConfig): string | null => {
    const err = validateEndpointConfig(next);
    if (err) return err;
    endpointsRef.current = next;
    setEndpointsState(next);
    return null;
  };

  const updateSettings = (patch: Partial<BrowserSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const resetBrowserIdentity = async () => {
    await clearBrowserIdentityStore();
    const fresh = await loadOrCreateBrowserIdentity();
    setIdentity(fresh);
    if (accessToken) {
      await ensureBrowserDeviceRegistered(endpointsRef.current.apiBaseUrl, accessToken, fresh);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        expiresAtMs,
        identity,
        endpoints,
        settings,
        authError,
        setEndpoints,
        updateSettings,
        login,
        registerAccount,
        refreshSession,
        logout,
        resetBrowserIdentity,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
