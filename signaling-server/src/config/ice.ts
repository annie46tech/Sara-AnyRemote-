import crypto from 'node:crypto';
import type { ServerConfig } from './env.js';

export interface IceServerDescriptor {
  urls: string[];
  username?: string;
  credential?: string;
}

export interface IceConfigSnapshot {
  mode: 'disabled' | 'stun_only' | 'turn_ephemeral';
  wanEnabled: boolean;
  turnEnabled: boolean;
  tlsRelayConfigured: boolean;
  ttlSeconds: number;
  expiresAtUnix: number | null;
  iceServers: IceServerDescriptor[];
  notice: string;
}

/**
 * Phase 3.5 / Phase 4 STUN/TURN Configuration & Ephemeral Credential Provider.
 * Defaults to `disabled` in unconfigured environments.
 * Never returns shared secrets to clients or frontend applications.
 */
export class IceConfigProvider {
  constructor(private readonly config: ServerConfig) {}

  getSessionIceConfig(subjectId: string, nowUnixSec = Math.floor(Date.now() / 1000)): IceConfigSnapshot {
    if (this.config.iceMode === 'disabled') {
      return {
        mode: 'disabled',
        wanEnabled: false,
        turnEnabled: false,
        tlsRelayConfigured: false,
        ttlSeconds: 0,
        expiresAtUnix: null,
        iceServers: [],
        notice: 'STUN/TURN relay disabled; configure SARA_ICE_MODE=turn_ephemeral with Coturn for WAN fallback.',
      };
    }

    const descriptors: IceServerDescriptor[] = [];
    if (this.config.stunUrls.length > 0) {
      descriptors.push({ urls: this.config.stunUrls });
    }

    if (this.config.iceMode === 'stun_only') {
      return {
        mode: 'stun_only',
        wanEnabled: this.config.stunUrls.length > 0,
        turnEnabled: false,
        tlsRelayConfigured: false,
        ttlSeconds: 0,
        expiresAtUnix: null,
        iceServers: descriptors,
        notice: 'STUN server URLs configured without TURN relay.',
      };
    }

    // Ephemeral HMAC-SHA1 credential compatible with coturn use-auth-secret
    const expiryUnix = nowUnixSec + this.config.turnTtlSeconds;
    const safeSubject = subjectId.replace(/[^a-zA-Z0-9_-]/g, '');
    const username = `${expiryUnix}:${safeSubject}`;
    const credential = crypto
      .createHmac('sha1', this.config.turnSharedSecret)
      .update(username)
      .digest('base64');

    descriptors.push({
      urls: this.config.turnUrls,
      username,
      credential,
    });

    const tlsRelayConfigured = this.config.turnUrls.some((u) => u.startsWith('turns:'));

    return {
      mode: 'turn_ephemeral',
      wanEnabled: true,
      turnEnabled: true,
      tlsRelayConfigured,
      ttlSeconds: this.config.turnTtlSeconds,
      expiresAtUnix: expiryUnix,
      iceServers: descriptors,
      notice: 'Time-limited ephemeral TURN credentials minted server-side.',
    };
  }
}
