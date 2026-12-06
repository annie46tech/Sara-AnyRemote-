import { z } from 'zod';
import crypto from 'node:crypto';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(0).max(65535).default(8787),
  HOST: z.string().min(1).default('127.0.0.1'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  SARA_DB_PATH: z.string().min(1).default('./data/sara-signaling.sqlite'),
  SARA_REGISTRATION_MODE: z.enum(['invite_only', 'open']).default('invite_only'),
  SARA_JWT_SECRET: z.string().optional(),
  SARA_CORS_ORIGINS: z.string().default('http://localhost:5173'),
  SARA_WS_AUTH_TIMEOUT_MS: z.coerce.number().int().min(100).max(60000).default(10000),
  SARA_WS_HEARTBEAT_TIMEOUT_MS: z.coerce.number().int().min(100).max(300000).default(45000),
  SARA_WS_HEARTBEAT_SWEEP_MS: z.coerce.number().int().min(50).max(60000).default(15000),
  SARA_WS_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10000).default(60),
  SARA_WS_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(100).max(300000).default(10000),
  SARA_REST_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10000).default(100),
  SARA_REST_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(100).max(300000).default(60000),
  SARA_ICE_MODE: z.enum(['disabled', 'stun_only', 'turn_ephemeral']).default('disabled'),
  SARA_STUN_URLS: z.string().default(''),
  SARA_TURN_URLS: z.string().default(''),
  SARA_TURN_SHARED_SECRET: z.string().default(''),
  SARA_TURN_TTL_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),
});

export interface ServerConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  host: string;
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  dbPath: string;
  registrationMode: 'invite_only' | 'open';
  jwtSecret: string;
  corsOrigins: string[];
  wsAuthTimeoutMs: number;
  wsHeartbeatTimeoutMs: number;
  wsHeartbeatSweepMs: number;
  wsRateLimitMax: number;
  wsRateLimitWindowMs: number;
  restRateLimitMax: number;
  restRateLimitWindowMs: number;
  iceMode: 'disabled' | 'stun_only' | 'turn_ephemeral';
  stunUrls: string[];
  turnUrls: string[];
  turnSharedSecret: string;
  turnTtlSeconds: number;
}

export type PartialConfigOverrides = Partial<ServerConfig>;

function splitCsv(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function loadConfig(overrides: PartialConfigOverrides = {}): ServerConfig {
  const parsed = EnvSchema.parse(process.env);
  const jwtSecret =
    overrides.jwtSecret ??
    (parsed.SARA_JWT_SECRET && parsed.SARA_JWT_SECRET.length >= 32
      ? parsed.SARA_JWT_SECRET
      : parsed.NODE_ENV === 'production'
        ? (() => {
            throw new Error('SARA_JWT_SECRET (>= 32 chars) is required in production.');
          })()
        : crypto.randomBytes(32).toString('hex'));

  const iceMode = overrides.iceMode ?? parsed.SARA_ICE_MODE;
  const turnSharedSecret = overrides.turnSharedSecret ?? parsed.SARA_TURN_SHARED_SECRET;
  const turnUrls = overrides.turnUrls ?? splitCsv(parsed.SARA_TURN_URLS);

  if (iceMode === 'turn_ephemeral' && (!turnSharedSecret || turnUrls.length === 0)) {
    throw new Error(
      'SARA_ICE_MODE=turn_ephemeral requires non-empty SARA_TURN_SHARED_SECRET and SARA_TURN_URLS.'
    );
  }

  return {
    nodeEnv: overrides.nodeEnv ?? parsed.NODE_ENV,
    port: overrides.port ?? parsed.PORT,
    host: overrides.host ?? parsed.HOST,
    logLevel: overrides.logLevel ?? parsed.LOG_LEVEL,
    dbPath: overrides.dbPath ?? parsed.SARA_DB_PATH,
    registrationMode: overrides.registrationMode ?? parsed.SARA_REGISTRATION_MODE,
    jwtSecret,
    corsOrigins: overrides.corsOrigins ?? splitCsv(parsed.SARA_CORS_ORIGINS),
    wsAuthTimeoutMs: overrides.wsAuthTimeoutMs ?? parsed.SARA_WS_AUTH_TIMEOUT_MS,
    wsHeartbeatTimeoutMs: overrides.wsHeartbeatTimeoutMs ?? parsed.SARA_WS_HEARTBEAT_TIMEOUT_MS,
    wsHeartbeatSweepMs: overrides.wsHeartbeatSweepMs ?? parsed.SARA_WS_HEARTBEAT_SWEEP_MS,
    wsRateLimitMax: overrides.wsRateLimitMax ?? parsed.SARA_WS_RATE_LIMIT_MAX,
    wsRateLimitWindowMs: overrides.wsRateLimitWindowMs ?? parsed.SARA_WS_RATE_LIMIT_WINDOW_MS,
    restRateLimitMax: overrides.restRateLimitMax ?? parsed.SARA_REST_RATE_LIMIT_MAX,
    restRateLimitWindowMs: overrides.restRateLimitWindowMs ?? parsed.SARA_REST_RATE_LIMIT_WINDOW_MS,
    iceMode,
    stunUrls: overrides.stunUrls ?? splitCsv(parsed.SARA_STUN_URLS),
    turnUrls,
    turnSharedSecret,
    turnTtlSeconds: overrides.turnTtlSeconds ?? parsed.SARA_TURN_TTL_SECONDS,
  };
}
