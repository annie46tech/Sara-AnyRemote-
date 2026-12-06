import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import { loadConfig, type PartialConfigOverrides, type ServerConfig } from './config/env.js';
import { IceConfigProvider } from './config/ice.js';
import { DatabaseStore } from './db/database.js';
import { ServerMetrics } from './monitoring/metrics.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerDeviceRoutes } from './routes/devices.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerInviteRoutes } from './routes/invites.js';
import { registerSessionRoutes } from './routes/sessions.js';
import { SignalingHub } from './ws/signalingHub.js';

export interface SaraAppContext {
  app: FastifyInstance;
  config: ServerConfig;
  db: DatabaseStore;
  hub: SignalingHub;
  iceProvider: IceConfigProvider;
  metrics: ServerMetrics;
}

export async function buildApp(overrides: PartialConfigOverrides = {}): Promise<SaraAppContext> {
  const config = loadConfig(overrides);
  const app = Fastify({
    logger: {
      level: config.logLevel,
      redact: ['req.headers.authorization', 'req.headers.cookie'],
    },
    bodyLimit: 262144,
  });

  const db = new DatabaseStore(config.dbPath);
  const iceProvider = new IceConfigProvider(config);
  const metrics = new ServerMetrics();
  const hub = new SignalingHub(config, db, iceProvider, app.log, metrics);

  app.addHook('onRequest', async () => {
    metrics.httpRequestsTotal++;
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
  });

  await app.register(cors, {
    origin: config.corsOrigins,
    credentials: true,
  });

  await app.register(rateLimit, {
    max: config.restRateLimitMax,
    timeWindow: config.restRateLimitWindowMs,
    allowList: (req) => req.url === '/health' || req.url === '/api/v1/health',
  });

  await app.register(websocket, {
    options: {
      maxPayload: 65536,
    },
  });

  app.setErrorHandler((err: Error & { statusCode?: number; code?: string }, _req, reply) => {
    const status = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
    if (status === 429) {
      metrics.rateLimitRejectionsTotal++;
    }
    if (status >= 500) {
      app.log.error({ err }, 'Unhandled signaling server error');
    }
    reply.code(status).send({
      error: {
        code: err.code ?? (status === 429 ? 'RATE_LIMITED' : 'INTERNAL_ERROR'),
        message: status >= 500 ? 'Internal server error.' : err.message,
      },
    });
  });

  registerHealthRoutes(app, config, db, hub, metrics);
  registerAuthRoutes(app, config, db, metrics, hub);
  registerInviteRoutes(app, config, db);
  registerDeviceRoutes(app, config, db, hub);
  registerSessionRoutes(app, config, db, hub, iceProvider, metrics);
  hub.registerRoutes(app);

  hub.start();
  const retentionTimer = setInterval(() => db.runRetentionCleanup(), 60_000);
  retentionTimer.unref();

  app.addHook('onClose', async () => {
    clearInterval(retentionTimer);
    hub.stop();
    db.close();
  });

  return { app, config, db, hub, iceProvider, metrics };
}
