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
  ttlSeconds: number;
  iceServers: IceServerDescriptor[];
  notice: string;
}

/**
 * Phase 3.5 STUN/TURN Preparation Boundary.
 * Defaults to `disabled` in Phase 3 (LAN / controlled local test only).
 * Never issues unauthenticated public TURN credentials.
 */
export class IceConfigProvider {
  constructor(private readonly config: ServerConfig) {}

  getSessionIceConfig(subjectId: string, nowUnixSec = Math.floor(Date.now() / 1000)): IceConfigSnapshot {
    if (this.config.iceMode === 'disabled') {
      return {
        mode: 'disabled',
        wanEnabled: false,
        turnEnabled: false,
        ttlSeconds: 0,
        iceServers: [],
        notice: 'STUN/TURN relay disabled in Phase 3 baseline; WAN connectivity deferred to Phase 4.',
      };
    }

    const descriptors: IceServerDescriptor[] = [];
    if (this.config.stunUrls.length > 0) {
      descriptors.push({ urls: this.config.stunUrls });
    }

    if (this.config.iceMode === 'stun_only') {
      return {
        mode: 'stun_only',
        wanEnabled: false,
        turnEnabled: false,
        ttlSeconds: 0,
        iceServers: descriptors,
        notice: 'STUN discovery URLs configured without TURN relay.',
      };
    }

    // Ephemeral HMAC-SHA1 credential compatible with coturn use-auth-secret (for Phase 4 enablement)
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

    return {
      mode: 'turn_ephemeral',
      wanEnabled: false,
      turnEnabled: true,
      ttlSeconds: this.config.turnTtlSeconds,
      iceServers: descriptors,
      notice: 'Ephemeral time-limited TURN credentials prepared.',
    };
  }
}
