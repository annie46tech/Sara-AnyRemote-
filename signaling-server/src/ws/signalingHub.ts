import crypto from 'node:crypto';
import type { FastifyInstance, FastifyBaseLogger, FastifyRequest, FastifyReply } from 'fastify';
import type { WebSocket } from 'ws';
import { z } from 'zod';
import type { ServerConfig } from '../config/env.js';
import type { IceConfigProvider } from '../config/ice.js';
import type { DatabaseStore, DevicePlatform } from '../db/database.js';
import type { ServerMetrics } from '../monitoring/metrics.js';
import {
  deriveDeviceId,
  expectedPrefixForPlatform,
  fromBase64Url,
  toBase64Url,
  verifyEd25519Signature,
} from '../crypto/identity.js';

const RegisterPayloadSchema = z.object({
  deviceId: z.string().min(6).max(64),
  deviceName: z.string().min(1).max(120),
  platform: z.enum(['windows', 'android', 'ios', 'web', 'mobile']),
  ed25519Pub: z.string().min(40).max(64),
  x25519Pub: z.string().min(40).max(64),
  appVersion: z.string().max(48).optional(),
});

const EnvelopeSchema = z.object({
  type: z.enum([
    'register',
    'auth_response',
    'ping',
    'pong',
    'pair_request',
    'pair_approved',
    'pair_rejected',
    'session_offer',
    'session_answer',
    'session_rejected',
    'session_terminate',
    'ice_candidate',
    'ice_restart',
    'revoke_peer',
  ]),
  from: z.string().max(64).nullish(),
  to: z.string().max(64).nullish(),
  sessionId: z.string().max(128).nullish(),
  nonce: z.string().max(128).nullish(),
  signature: z.string().max(256).nullish(),
  sealedPayload: z.string().max(32768).nullish(),
  payload: z.string().max(32768).nullish(),
  iceServers: z.array(z.any()).nullish(),
  timestamp: z.number().int().nullish(),
});

type ParsedEnvelope = z.infer<typeof EnvelopeSchema>;

interface PendingRegistration {
  deviceId: string;
  deviceName: string;
  platform: DevicePlatform;
  ed25519Pub: string;
  x25519Pub: string;
  appVersion?: string;
  challengeNonce: string;
}

interface SocketSession {
  id: string;
  socket: WebSocket;
  authenticated: boolean;
  deviceId: string | null;
  pending: PendingRegistration | null;
  lastHeartbeatAt: number;
  authTimer: NodeJS.Timeout | null;
  rateTimestamps: number[];
}

export class SignalingHub {
  private readonly connections = new Map<string, SocketSession>();
  private readonly allSockets = new Set<SocketSession>();
  private sweepTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly config: ServerConfig,
    private readonly db: DatabaseStore,
    private readonly iceProvider: IceConfigProvider,
    private readonly logger: FastifyBaseLogger,
    private readonly metrics?: ServerMetrics
  ) {}

  start(): void {
    if (this.sweepTimer) return;
    this.sweepTimer = setInterval(() => this.sweepStaleConnections(), this.config.wsHeartbeatSweepMs);
    this.sweepTimer.unref();
  }

  stop(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    for (const conn of this.allSockets) {
      if (conn.authTimer) clearTimeout(conn.authTimer);
      try {
        conn.socket.close(1001, 'Server shutting down');
      } catch {
        // ignore
      }
    }
    this.connections.clear();
    this.allSockets.clear();
  }

  isDeviceOnline(deviceId: string): boolean {
    const conn = this.connections.get(deviceId);
    return Boolean(conn && conn.authenticated && conn.socket.readyState === 1);
  }

  getOnlineDeviceIds(): string[] {
    return Array.from(this.connections.keys()).filter((id) => this.isDeviceOnline(id));
  }

  disconnectDevice(deviceId: string, code: number, reason: string): void {
    const conn = this.connections.get(deviceId);
    if (!conn) return;
    this.connections.delete(deviceId);
    try {
      conn.socket.close(code, reason);
    } catch {
      // ignore
    }
  }

  sendToDevice(deviceId: string, envelope: Record<string, unknown>): boolean {
    const conn = this.connections.get(deviceId);
    if (!conn || !conn.authenticated || conn.socket.readyState !== 1) {
      return false;
    }
    this.sendJson(conn.socket, envelope);
    return true;
  }

  private isOriginAllowed(originHeader: string | string[] | undefined): boolean {
    if (!originHeader) {
      // Non-browser native clients (Windows C# ClientWebSocket, Android dart:io WebSocket) omit Origin.
      return true;
    }
    const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
    if (!origin) return true;
    const normalized = origin.trim().replace(/\/+$/, '').toLowerCase();
    for (const allowed of this.config.corsOrigins) {
      const candidate = allowed.trim().replace(/\/+$/, '').toLowerCase();
      if (candidate === '*' || candidate === normalized) {
        return true;
      }
    }
    return false;
  }

  registerRoutes(app: FastifyInstance): void {
    const handler = (socket: WebSocket, req: FastifyRequest) => {
      if (!this.isOriginAllowed(req.headers.origin)) {
        this.sendError(socket, 'ORIGIN_FORBIDDEN', 'Origin not allowed.');
        try {
          socket.close(4003, 'Origin not allowed');
        } catch {
          // ignore
        }
        return;
      }
      this.handleConnection(socket);
    };
    const wsRouteOpts = {
      websocket: true as const,
      preValidation: async (req: FastifyRequest, reply: FastifyReply) => {
        if (!this.isOriginAllowed(req.headers.origin)) {
          this.logger.warn({ origin: req.headers.origin }, 'Rejected WebSocket upgrade from disallowed Origin');
          return reply.code(403).send({
            error: {
              code: 'ORIGIN_FORBIDDEN',
              message: 'WebSocket origin is not allowed.',
            },
          });
        }
      },
      config: {
        rateLimit: {
          max: Math.max(30, this.config.restRateLimitMax),
          timeWindow: this.config.restRateLimitWindowMs,
        },
      },
    };
    app.get('/ws', wsRouteOpts, handler);
    app.get('/v1/ws', wsRouteOpts, handler);
  }

  private handleConnection(socket: WebSocket): void {
    const conn: SocketSession = {
      id: crypto.randomUUID(),
      socket,
      authenticated: false,
      deviceId: null,
      pending: null,
      lastHeartbeatAt: Date.now(),
      authTimer: null,
      rateTimestamps: [],
    };
    this.allSockets.add(conn);
    if (this.metrics) this.metrics.wsConnectionsTotal++;

    conn.authTimer = setTimeout(() => {
      if (!conn.authenticated) {
        this.sendError(socket, 'AUTH_TIMEOUT', 'Authentication challenge timed out.');
        try {
          socket.close(4001, 'Authentication timeout');
        } catch {
          // ignore
        }
      }
    }, this.config.wsAuthTimeoutMs);
    conn.authTimer.unref();

    socket.on('pong', () => {
      conn.lastHeartbeatAt = Date.now();
      if (conn.deviceId) {
        this.db.touchDeviceLastSeen(conn.deviceId);
      }
    });

    socket.on('message', (raw: Buffer | ArrayBuffer | Buffer[]) => {
      this.handleRawMessage(conn, raw);
    });

    socket.on('close', () => {
      this.cleanupSocket(conn);
    });

    socket.on('error', () => {
      this.cleanupSocket(conn);
    });
  }

  private cleanupSocket(conn: SocketSession): void {
    if (conn.authTimer) {
      clearTimeout(conn.authTimer);
      conn.authTimer = null;
    }
    this.allSockets.delete(conn);
    if (conn.authenticated && this.metrics) this.metrics.wsDisconnectsTotal++;
    if (conn.deviceId && this.connections.get(conn.deviceId) === conn) {
      this.connections.delete(conn.deviceId);
    }
  }

  private sweepStaleConnections(): void {
    const now = Date.now();
    for (const conn of Array.from(this.allSockets)) {
      if (!conn.authenticated) continue;
      if (now - conn.lastHeartbeatAt > this.config.wsHeartbeatTimeoutMs) {
        const deviceId = conn.deviceId ?? 'unknown';
        this.logger.warn({ deviceId }, 'Closing stale signaling socket after heartbeat timeout');
        if (this.metrics) this.metrics.wsHeartbeatTimeoutsTotal++;
        this.db.recordAudit({
          actorType: 'device',
          actorId: deviceId,
          eventType: 'ws_heartbeat_timeout',
          outcome: 'denied',
        });
        if (conn.deviceId && this.connections.get(conn.deviceId) === conn) {
          this.connections.delete(conn.deviceId);
        }
        try {
          conn.socket.close(4008, 'Heartbeat timeout');
        } catch {
          // ignore
        }
        this.allSockets.delete(conn);
      }
    }
  }

  private checkWsRateLimit(conn: SocketSession): boolean {
    const now = Date.now();
    const cutoff = now - this.config.wsRateLimitWindowMs;
    conn.rateTimestamps = conn.rateTimestamps.filter((t) => t > cutoff);
    conn.rateTimestamps.push(now);
    return conn.rateTimestamps.length <= this.config.wsRateLimitMax;
  }

  private handleRawMessage(conn: SocketSession, raw: Buffer | ArrayBuffer | Buffer[]): void {
    if (!this.checkWsRateLimit(conn)) {
      if (this.metrics) this.metrics.rateLimitRejectionsTotal++;
      this.sendError(conn.socket, 'RATE_LIMITED', 'Too many signaling messages.');
      this.db.recordAudit({
        actorType: 'device',
        actorId: conn.deviceId ?? conn.id,
        eventType: 'ws_rate_limited',
        outcome: 'denied',
      });
      if (conn.rateTimestamps.length > this.config.wsRateLimitMax * 2) {
        try {
          conn.socket.close(4029, 'Rate limit exceeded');
        } catch {
          // ignore
        }
      }
      return;
    }

    let text: string;
    try {
      text = Buffer.isBuffer(raw)
        ? raw.toString('utf8')
        : Array.isArray(raw)
          ? Buffer.concat(raw).toString('utf8')
          : Buffer.from(raw).toString('utf8');
    } catch {
      this.sendError(conn.socket, 'INVALID_FRAME', 'Invalid UTF-8 frame.');
      return;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(text);
    } catch {
      this.sendError(conn.socket, 'INVALID_JSON', 'Signaling message is not valid JSON.');
      return;
    }

    const result = EnvelopeSchema.safeParse(parsedJson);
    if (!result.success) {
      this.sendError(conn.socket, 'INVALID_ENVELOPE', 'Envelope failed schema validation.');
      return;
    }

    const env = result.data;
    conn.lastHeartbeatAt = Date.now();

    if (!conn.authenticated) {
      if (env.type === 'register') {
        this.handleRegister(conn, env);
      } else if (env.type === 'auth_response') {
        this.handleAuthResponse(conn, env);
      } else {
        this.sendError(conn.socket, 'UNAUTHENTICATED', 'Complete registration challenge first.');
      }
      return;
    }

    const senderId = conn.deviceId!;
    if (this.db.isDeviceRevoked(senderId)) {
      this.sendError(conn.socket, 'DEVICE_REVOKED', 'Device has been revoked.');
      this.disconnectDevice(senderId, 4003, 'Device revoked');
      return;
    }

    if (env.from && env.from !== senderId) {
      this.sendError(conn.socket, 'SENDER_SPOOFING', 'Envelope sender does not match authenticated device.');
      this.db.recordAudit({
        actorType: 'device',
        actorId: senderId,
        eventType: 'sender_spoofing_attempt',
        targetId: env.from,
        outcome: 'denied',
      });
      return;
    }

    this.db.touchDeviceLastSeen(senderId);

    switch (env.type) {
      case 'ping':
        this.sendJson(conn.socket, { type: 'pong', timestamp: Math.floor(Date.now() / 1000) });
        break;
      case 'pong':
        break;
      case 'pair_request':
        this.handlePairRequest(conn, senderId, env);
        break;
      case 'pair_approved':
      case 'pair_rejected':
        this.handlePairDecision(conn, senderId, env);
        break;
      case 'session_offer':
        this.handleSessionOffer(conn, senderId, env);
        break;
      case 'session_answer':
      case 'session_rejected':
      case 'session_terminate':
        this.handleSessionStateEnvelope(conn, senderId, env);
        break;
      case 'ice_candidate':
      case 'ice_restart':
        this.handleSessionIceEnvelope(conn, senderId, env);
        break;
      case 'revoke_peer':
        this.handleRevokePeer(conn, senderId, env);
        break;
      default:
        this.sendError(conn.socket, 'UNSUPPORTED_TYPE', `Unsupported message type: ${env.type}`);
    }
  }

  private handleRegister(conn: SocketSession, env: ParsedEnvelope): void {
    if (!env.payload) {
      this.sendError(conn.socket, 'INVALID_REGISTER', 'Missing registration payload JSON.');
      return;
    }

    let rawReg: unknown;
    try {
      rawReg = JSON.parse(env.payload);
    } catch {
      this.sendError(conn.socket, 'INVALID_REGISTER', 'Registration payload is not valid JSON.');
      return;
    }

    const regResult = RegisterPayloadSchema.safeParse(rawReg);
    if (!regResult.success) {
      this.sendError(conn.socket, 'INVALID_REGISTER', 'Invalid registration fields.');
      return;
    }

    const reg = regResult.data;
    const expectedPrefix = expectedPrefixForPlatform(reg.platform);
    let derivedId: string;
    try {
      const edRaw = fromBase64Url(reg.ed25519Pub);
      const xRaw = fromBase64Url(reg.x25519Pub);
      if (edRaw.length !== 32 || xRaw.length !== 32) {
        this.sendError(conn.socket, 'INVALID_KEY', 'Public keys must be 32-byte Base64Url values.');
        return;
      }
      derivedId = deriveDeviceId(edRaw, expectedPrefix);
    } catch {
      this.sendError(conn.socket, 'INVALID_KEY', 'Malformed public key encoding.');
      return;
    }

    if (derivedId.toUpperCase() !== reg.deviceId.toUpperCase()) {
      this.sendError(
        conn.socket,
        'DEVICE_ID_MISMATCH',
        'Device ID does not match Ed25519 public key fingerprint.'
      );
      this.db.recordAudit({
        actorType: 'device',
        actorId: reg.deviceId,
        eventType: 'ws_register_id_mismatch',
        outcome: 'denied',
      });
      return;
    }

    if (this.db.isDeviceRevoked(reg.deviceId)) {
      this.sendError(conn.socket, 'DEVICE_REVOKED', 'This device has been revoked.');
      this.db.recordAudit({
        actorType: 'device',
        actorId: reg.deviceId,
        eventType: 'ws_revoked_login_blocked',
        outcome: 'denied',
      });
      try {
        conn.socket.close(4003, 'Device revoked');
      } catch {
        // ignore
      }
      return;
    }

    const existing = this.db.findDeviceById(reg.deviceId);
    if (existing && existing.ed25519PubB64u !== reg.ed25519Pub) {
      this.sendError(conn.socket, 'KEY_CONFLICT', 'Registered public key mismatch.');
      return;
    }

    const nonce = toBase64Url(crypto.randomBytes(32));
    conn.pending = {
      deviceId: reg.deviceId,
      deviceName: reg.deviceName,
      platform: reg.platform,
      ed25519Pub: reg.ed25519Pub,
      x25519Pub: reg.x25519Pub,
      appVersion: reg.appVersion,
      challengeNonce: nonce,
    };

    this.sendJson(conn.socket, {
      type: 'auth_challenge',
      nonce,
      timestamp: Math.floor(Date.now() / 1000),
    });
  }

  private handleAuthResponse(conn: SocketSession, env: ParsedEnvelope): void {
    const pending = conn.pending;
    if (!pending) {
      this.sendError(conn.socket, 'NO_CHALLENGE', 'Send register before auth_response.');
      return;
    }

    if (!env.nonce || !env.signature || !env.timestamp) {
      this.sendError(conn.socket, 'INVALID_AUTH_RESPONSE', 'Missing nonce, signature, or timestamp.');
      return;
    }

    if (env.nonce !== pending.challengeNonce || (env.from && env.from !== pending.deviceId)) {
      this.sendError(conn.socket, 'AUTH_MISMATCH', 'Challenge nonce or device ID mismatch.');
      return;
    }

    const nowUnix = Math.floor(Date.now() / 1000);
    if (Math.abs(nowUnix - env.timestamp) > 60) {
      this.sendError(conn.socket, 'STALE_TIMESTAMP', 'Authentication timestamp outside ±60s window.');
      this.db.recordAudit({
        actorType: 'device',
        actorId: pending.deviceId,
        eventType: 'ws_auth_stale_timestamp',
        outcome: 'denied',
      });
      return;
    }

    if (!this.db.consumeNonce(pending.deviceId, env.nonce, 120)) {
      this.sendError(conn.socket, 'REPLAY_DETECTED', 'Authentication nonce has already been used.');
      this.db.recordAudit({
        actorType: 'device',
        actorId: pending.deviceId,
        eventType: 'ws_auth_replay_blocked',
        outcome: 'denied',
      });
      return;
    }

    const signedString = `auth|${pending.deviceId}|${env.nonce}|${env.timestamp}`;
    if (!verifyEd25519Signature(pending.ed25519Pub, signedString, env.signature)) {
      if (this.metrics) this.metrics.authFailuresTotal++;
      this.sendError(conn.socket, 'INVALID_SIGNATURE', 'Ed25519 signature verification failed.');
      this.db.recordAudit({
        actorType: 'device',
        actorId: pending.deviceId,
        eventType: 'ws_auth_bad_signature',
        outcome: 'denied',
      });
      return;
    }

    this.db.upsertDevice({
      deviceId: pending.deviceId,
      deviceName: pending.deviceName,
      platform: pending.platform,
      ed25519PubB64u: pending.ed25519Pub,
      x25519PubB64u: pending.x25519Pub,
      appVersion: pending.appVersion ?? null,
    });

    const previous = this.connections.get(pending.deviceId);
    if (previous && previous !== conn) {
      try {
        previous.socket.close(4009, 'Superseded by new connection');
      } catch {
        // ignore
      }
    }

    if (conn.authTimer) {
      clearTimeout(conn.authTimer);
      conn.authTimer = null;
    }

    conn.authenticated = true;
    conn.deviceId = pending.deviceId;
    conn.pending = null;
    conn.lastHeartbeatAt = Date.now();
    this.connections.set(pending.deviceId, conn);

    this.db.recordAudit({
      actorType: 'device',
      actorId: pending.deviceId,
      eventType: 'ws_authenticated',
      outcome: 'allowed',
    });

    this.sendJson(conn.socket, {
      type: 'auth_ok',
      to: pending.deviceId,
      timestamp: nowUnix,
    });
  }

  private handlePairRequest(conn: SocketSession, senderId: string, env: ParsedEnvelope): void {
    if (!env.to || !env.payload) {
      this.sendError(conn.socket, 'INVALID_PAIR_REQUEST', 'Target device and payload are required.');
      return;
    }
    if (this.db.isDeviceRevoked(env.to) || !this.db.findDeviceById(env.to)) {
      this.sendError(conn.socket, 'TARGET_UNAVAILABLE', 'Target host device is unknown or revoked.');
      return;
    }

    this.db.createPairingRequest({
      hostDeviceId: env.to,
      clientDeviceId: senderId,
      ttlSeconds: 120,
    });

    const delivered = this.sendToDevice(env.to, { ...env, from: senderId });
    if (!delivered) {
      this.sendError(conn.socket, 'PEER_OFFLINE', `Target device ${env.to} is offline.`);
    }
  }

  private handlePairDecision(conn: SocketSession, senderId: string, env: ParsedEnvelope): void {
    if (!env.to) {
      this.sendError(conn.socket, 'INVALID_PAIR_DECISION', 'Target client device ID is required.');
      return;
    }
    const approved = env.type === 'pair_approved';
    if (!approved && this.metrics) {
      this.metrics.pairingFailuresTotal++;
    }
    this.db.decidePendingPairings(senderId, env.to, approved);
    this.db.recordAudit({
      actorType: 'device',
      actorId: senderId,
      eventType: approved ? 'pairing_approved' : 'pairing_rejected',
      targetId: env.to,
      outcome: approved ? 'allowed' : 'info',
    });
    this.sendToDevice(env.to, { ...env, from: senderId });
  }

  private handleSessionOffer(conn: SocketSession, senderId: string, env: ParsedEnvelope): void {
    if (!env.to || !env.sessionId) {
      this.sendError(conn.socket, 'INVALID_SESSION_OFFER', 'Target device and sessionId are required.');
      return;
    }
    if (!this.db.hasActiveTrustLink(senderId, env.to)) {
      if (this.metrics) this.metrics.sessionsRejectedTotal++;
      this.sendError(
        conn.socket,
        'UNAUTHORIZED_SESSION',
        'No active trusted pairing exists between source and target device.'
      );
      this.db.recordAudit({
        actorType: 'device',
        actorId: senderId,
        eventType: 'unauthorized_session_offer',
        targetId: env.to,
        outcome: 'denied',
      });
      return;
    }

    if (this.db.findSessionById(env.sessionId)) {
      this.sendError(conn.socket, 'DUPLICATE_SESSION_ID', 'Session ID already exists.');
      return;
    }

    this.db.createSession({
      sessionId: env.sessionId,
      hostDeviceId: env.to,
      clientDeviceId: senderId,
    });
    if (this.metrics) this.metrics.sessionsCreatedTotal++;

    const iceSnapshot = this.iceProvider.getSessionIceConfig(env.sessionId);
    if (iceSnapshot.turnEnabled && this.metrics) {
      this.metrics.turnCredentialsMintedTotal++;
    }
    const delivered = this.sendToDevice(env.to, {
      ...env,
      from: senderId,
      iceServers: iceSnapshot.iceServers,
    });

    if (!delivered) {
      if (this.metrics) this.metrics.webrtcFailuresTotal++;
      this.db.updateSessionState(env.sessionId, 'terminated', 'host_offline');
      this.sendError(conn.socket, 'PEER_OFFLINE', `Host ${env.to} is not currently online.`);
      return;
    }

    this.db.recordAudit({
      actorType: 'device',
      actorId: senderId,
      eventType: 'session_requested',
      targetId: env.sessionId,
      outcome: 'allowed',
    });
  }

  private handleSessionStateEnvelope(conn: SocketSession, senderId: string, env: ParsedEnvelope): void {
    if (!env.to || !env.sessionId) {
      this.sendError(conn.socket, 'INVALID_SESSION_EVENT', 'Target device and sessionId are required.');
      return;
    }

    const session = this.db.findSessionById(env.sessionId);
    if (!session || !this.isSessionParticipantPair(session, senderId, env.to)) {
      this.sendError(conn.socket, 'UNAUTHORIZED_SESSION', 'Sender is not authorized for this session.');
      return;
    }

    if (env.type === 'session_answer') {
      this.db.updateSessionState(env.sessionId, 'active');
    } else if (env.type === 'session_rejected') {
      if (this.metrics) this.metrics.webrtcFailuresTotal++;
      this.db.updateSessionState(env.sessionId, 'rejected', 'rejected_by_peer');
    } else if (env.type === 'session_terminate') {
      this.db.updateSessionState(env.sessionId, 'terminated', 'terminated_by_peer');
    }

    this.sendToDevice(env.to, { ...env, from: senderId });
  }

  private handleSessionIceEnvelope(conn: SocketSession, senderId: string, env: ParsedEnvelope): void {
    if (!env.to || !env.sessionId) {
      this.sendError(conn.socket, 'INVALID_ICE_ENVELOPE', 'Target device and sessionId are required.');
      return;
    }

    const session = this.db.findSessionById(env.sessionId);
    if (
      !session ||
      (session.state !== 'requested' && session.state !== 'active') ||
      !this.isSessionParticipantPair(session, senderId, env.to) ||
      !this.db.hasActiveTrustLink(senderId, env.to)
    ) {
      this.sendError(conn.socket, 'UNAUTHORIZED_SESSION', 'ICE relay rejected for inactive or untrusted session.');
      return;
    }

    this.sendToDevice(env.to, { ...env, from: senderId });
  }

  private handleRevokePeer(conn: SocketSession, senderId: string, env: ParsedEnvelope): void {
    if (!env.to) {
      this.sendError(conn.socket, 'INVALID_REVOKE', 'Target peer device ID is required.');
      return;
    }
    this.db.revokeTrustLinkBetween(senderId, env.to);
    this.db.recordAudit({
      actorType: 'device',
      actorId: senderId,
      eventType: 'peer_trust_revoked',
      targetId: env.to,
      outcome: 'info',
    });
    this.sendToDevice(env.to, { ...env, from: senderId });
  }

  private isSessionParticipantPair(
    session: { hostDeviceId: string; clientDeviceId: string },
    a: string,
    b: string
  ): boolean {
    return (
      (session.hostDeviceId === a && session.clientDeviceId === b) ||
      (session.hostDeviceId === b && session.clientDeviceId === a)
    );
  }

  private sendJson(socket: WebSocket, payload: Record<string, unknown>): void {
    if (socket.readyState === 1) {
      socket.send(JSON.stringify(payload));
    }
  }

  private sendError(socket: WebSocket, code: string, message: string): void {
    this.sendJson(socket, {
      type: 'error',
      payload: JSON.stringify({ code, message }),
      timestamp: Math.floor(Date.now() / 1000),
    });
  }
}
