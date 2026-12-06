import type { FastifyInstance } from 'fastify';
import type { DatabaseStore } from '../db/database.js';
import type { SignalingHub } from '../ws/signalingHub.js';

export function registerHealthRoutes(
  app: FastifyInstance,
  db: DatabaseStore,
  hub: SignalingHub
): void {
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
}
