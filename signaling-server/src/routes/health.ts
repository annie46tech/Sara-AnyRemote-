import type { FastifyInstance } from 'fastify';
import type { ServerConfig } from '../config/env.js';
import type { DatabaseStore } from '../db/database.js';
import type { ServerMetrics } from '../monitoring/metrics.js';
import { createAuthGuard } from '../plugins/authGuard.js';
import type { SignalingHub } from '../ws/signalingHub.js';

export function registerHealthRoutes(
  app: FastifyInstance,
  config: ServerConfig,
  db: DatabaseStore,
  hub: SignalingHub,
  metrics: ServerMetrics
): void {
  const requireAuth = createAuthGuard(config);

  const buildStatus = () => ({
    status: 'ok',
    service: 'sara-signaling',
    project: 'AnyRemote',
    version: '0.2.0-beta.1',
    apiVersion: 'v1',
    uptimeSeconds: Math.floor(process.uptime()),
    onlineDevices: hub.getOnlineDeviceIds().length,
    activeSessions: db.countActiveSessions(),
  });

  app.get('/health', async () => buildStatus());
  app.get('/api/v1/health', async () => buildStatus());

  app.get('/api/v1/metrics', { preHandler: requireAuth }, async (request, reply) => {
    const role = request.authUser!.role;
    if (role !== 'admin' && role !== 'developer') {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: 'Operator or developer role required for metrics.' },
      });
    }
    return metrics.snapshot(hub.getOnlineDeviceIds().length, db.countActiveSessions());
  });

  app.get('/api/v1/audit-logs', { preHandler: requireAuth }, async (request, reply) => {
    const role = request.authUser!.role;
    if (role !== 'admin' && role !== 'developer') {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: 'Operator or developer role required for audit logs.' },
      });
    }
    return { events: db.listRecentAudits(50) };
  });
}
