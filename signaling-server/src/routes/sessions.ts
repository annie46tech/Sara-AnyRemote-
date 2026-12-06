import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ServerConfig } from '../config/env.js';
import type { IceConfigProvider } from '../config/ice.js';
import type { DatabaseStore } from '../db/database.js';
import type { ServerMetrics } from '../monitoring/metrics.js';
import type { SignalingHub } from '../ws/signalingHub.js';
import { createAuthGuard } from '../plugins/authGuard.js';

const IceRefreshSchema = z.object({
  sessionId: z.string().min(4).max(128).optional(),
});

const CreatePairingSchema = z.object({
  hostDeviceId: z.string().min(6).max(64),
  clientDeviceId: z.string().min(6).max(64),
  allowClipboard: z.boolean().default(false),
});

const RespondPairingSchema = z.object({
  approved: z.boolean(),
});

export function registerSessionRoutes(
  app: FastifyInstance,
  config: ServerConfig,
  db: DatabaseStore,
  hub: SignalingHub,
  iceProvider: IceConfigProvider,
  metrics: ServerMetrics
): void {
  const requireAuth = createAuthGuard(config);

  app.post('/api/v1/pairings', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = CreatePairingSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Invalid pairing request body.' },
      });
    }

    const { hostDeviceId, clientDeviceId, allowClipboard } = parsed.data;
    const host = db.findDeviceById(hostDeviceId);
    const client = db.findDeviceById(clientDeviceId);
    if (!host || !client || db.isDeviceRevoked(hostDeviceId) || db.isDeviceRevoked(clientDeviceId)) {
      return reply.code(404).send({
        error: { code: 'DEVICE_UNAVAILABLE', message: 'Host or client device unavailable.' },
      });
    }

    const userId = request.authUser!.sub;
    if (host.ownerUserId !== userId && client.ownerUserId !== userId) {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: 'You must own at least one device in this pairing.' },
      });
    }

    const pairing = db.createPairingRequest({
      hostDeviceId,
      clientDeviceId,
      allowClipboard,
    });

    return reply.code(201).send({ pairing });
  });

  app.post(
    '/api/v1/pairings/:pairingId/respond',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { pairingId } = request.params as { pairingId: string };
      const parsed = RespondPairingSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: { code: 'VALIDATION_ERROR', message: 'approved boolean is required.' },
        });
      }

      const existing = db.findPairingById(pairingId);
      if (!existing) {
        return reply.code(404).send({
          error: { code: 'PAIRING_NOT_FOUND', message: 'Pairing request not found.' },
        });
      }

      const host = db.findDeviceById(existing.hostDeviceId);
      if (!host || (host.ownerUserId !== request.authUser!.sub && request.authUser!.role !== 'admin')) {
        return reply.code(403).send({
          error: { code: 'FORBIDDEN', message: 'Only the host device owner may approve pairing.' },
        });
      }

      const updated = db.decidePairingById(pairingId, parsed.data.approved);
      db.recordAudit({
        actorType: 'user',
        actorId: request.authUser!.sub,
        eventType: parsed.data.approved ? 'pairing_approved' : 'pairing_rejected',
        targetId: pairingId,
        outcome: parsed.data.approved ? 'allowed' : 'info',
      });

      return reply.send({ pairing: updated });
    }
  );

  app.get('/api/v1/sessions', { preHandler: requireAuth }, async (request) => {
    return { sessions: db.listSessionsForUser(request.authUser!.sub) };
  });

  app.post(
    '/api/v1/sessions/:sessionId/terminate',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { sessionId } = request.params as { sessionId: string };
      const session = db.findSessionById(sessionId);
      if (!session) {
        return reply.code(404).send({
          error: { code: 'SESSION_NOT_FOUND', message: 'Session not found.' },
        });
      }

      const host = db.findDeviceById(session.hostDeviceId);
      const client = db.findDeviceById(session.clientDeviceId);
      const userId = request.authUser!.sub;
      if (
        host?.ownerUserId !== userId &&
        client?.ownerUserId !== userId &&
        request.authUser!.role !== 'admin'
      ) {
        return reply.code(403).send({
          error: { code: 'FORBIDDEN', message: 'Not authorized to terminate this session.' },
        });
      }

      db.updateSessionState(sessionId, 'terminated', 'terminated_via_api');
      const terminateEnv = {
        type: 'session_terminate',
        from: session.clientDeviceId,
        to: session.hostDeviceId,
        sessionId,
        timestamp: Math.floor(Date.now() / 1000),
      };
      hub.sendToDevice(session.hostDeviceId, terminateEnv);
      hub.sendToDevice(session.clientDeviceId, {
        ...terminateEnv,
        from: session.hostDeviceId,
        to: session.clientDeviceId,
      });

      db.recordAudit({
        actorType: 'user',
        actorId: userId,
        eventType: 'session_terminated',
        targetId: sessionId,
        outcome: 'allowed',
      });

      return reply.send({ session: db.findSessionById(sessionId) });
    }
  );

  app.get('/api/v1/ice-config', { preHandler: requireAuth }, async (request) => {
    const snap = iceProvider.getSessionIceConfig(request.authUser!.sub);
    if (snap.turnEnabled) {
      metrics.turnCredentialsMintedTotal++;
    }
    return snap;
  });

  app.post('/api/v1/sessions/ice-refresh', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = IceRefreshSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Invalid ice-refresh body.' },
      });
    }
    const userId = request.authUser!.sub;
    const sessionId = parsed.data.sessionId;
    if (sessionId) {
      const session = db.findSessionById(sessionId);
      if (!session) {
        return reply.code(404).send({
          error: { code: 'SESSION_NOT_FOUND', message: 'Session not found.' },
        });
      }
      const host = db.findDeviceById(session.hostDeviceId);
      const client = db.findDeviceById(session.clientDeviceId);
      if (host?.ownerUserId !== userId && client?.ownerUserId !== userId && request.authUser!.role !== 'admin') {
        return reply.code(403).send({
          error: { code: 'FORBIDDEN', message: 'Not authorized for this session.' },
        });
      }
    }
    const snap = iceProvider.getSessionIceConfig(sessionId ?? userId);
    if (snap.turnEnabled) {
      metrics.turnCredentialsMintedTotal++;
    }
    return snap;
  });
}
