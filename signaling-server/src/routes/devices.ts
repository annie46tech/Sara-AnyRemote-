import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ServerConfig } from '../config/env.js';
import type { DatabaseStore } from '../db/database.js';
import type { SignalingHub } from '../ws/signalingHub.js';
import {
  deriveDeviceId,
  expectedPrefixForPlatform,
  fromBase64Url,
} from '../crypto/identity.js';
import { createAuthGuard } from '../plugins/authGuard.js';

const RegisterDeviceSchema = z.object({
  deviceId: z.string().min(6).max(64),
  deviceName: z.string().min(1).max(120),
  platform: z.enum(['windows', 'android', 'ios', 'web', 'mobile']),
  ed25519Pub: z.string().min(40).max(64),
  x25519Pub: z.string().min(40).max(64),
  appVersion: z.string().max(48).optional(),
});

const RevokeBodySchema = z.object({
  reason: z.string().min(2).max(200).default('Revoked by owner'),
});

export function registerDeviceRoutes(
  app: FastifyInstance,
  config: ServerConfig,
  db: DatabaseStore,
  hub: SignalingHub
): void {
  const requireAuth = createAuthGuard(config);

  app.post('/api/v1/devices', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = RegisterDeviceSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Invalid device registration payload.' },
      });
    }

    const body = parsed.data;
    let derivedId: string;
    try {
      const edRaw = fromBase64Url(body.ed25519Pub);
      const xRaw = fromBase64Url(body.x25519Pub);
      if (edRaw.length !== 32 || xRaw.length !== 32) {
        return reply.code(400).send({
          error: { code: 'INVALID_KEY', message: 'Keys must be 32-byte Base64Url values.' },
        });
      }
      derivedId = deriveDeviceId(edRaw, expectedPrefixForPlatform(body.platform));
    } catch {
      return reply.code(400).send({
        error: { code: 'INVALID_KEY', message: 'Malformed public key encoding.' },
      });
    }

    if (derivedId.toUpperCase() !== body.deviceId.toUpperCase()) {
      return reply.code(400).send({
        error: {
          code: 'DEVICE_ID_MISMATCH',
          message: 'Device ID does not match Ed25519 public key fingerprint.',
        },
      });
    }

    if (db.isDeviceRevoked(body.deviceId)) {
      return reply.code(403).send({
        error: { code: 'DEVICE_REVOKED', message: 'Device has been permanently revoked.' },
      });
    }

    try {
      const device = db.upsertDevice({
        deviceId: body.deviceId,
        ownerUserId: request.authUser!.sub,
        deviceName: body.deviceName,
        platform: body.platform,
        ed25519PubB64u: body.ed25519Pub,
        x25519PubB64u: body.x25519Pub,
        appVersion: body.appVersion ?? null,
      });

      db.recordAudit({
        actorType: 'user',
        actorId: request.authUser!.sub,
        eventType: 'device_registered',
        targetId: device.deviceId,
        outcome: 'allowed',
      });

      return reply.code(201).send({
        device: {
          ...device,
          online: hub.isDeviceOnline(device.deviceId),
        },
      });
    } catch (err) {
      const code = err instanceof Error ? err.message : 'CONFLICT';
      return reply.code(409).send({
        error: { code, message: 'Device registration conflicts with an existing identity.' },
      });
    }
  });

  app.get('/api/v1/devices', { preHandler: requireAuth }, async (request) => {
    const devices = db.listDevicesByOwner(request.authUser!.sub).map((d) => ({
      ...d,
      online: hub.isDeviceOnline(d.deviceId),
    }));
    return { devices };
  });

  app.post('/api/v1/devices/:deviceId/revoke', { preHandler: requireAuth }, async (request, reply) => {
    const { deviceId } = request.params as { deviceId: string };
    const body = RevokeBodySchema.safeParse(request.body ?? {});
    const reason = body.success ? body.data.reason : 'Revoked by owner';

    const device = db.findDeviceById(deviceId);
    if (!device) {
      return reply.code(404).send({
        error: { code: 'DEVICE_NOT_FOUND', message: 'Device not found.' },
      });
    }

    if (device.ownerUserId !== request.authUser!.sub && request.authUser!.role !== 'admin') {
      db.recordAudit({
        actorType: 'user',
        actorId: request.authUser!.sub,
        eventType: 'unauthorized_revoke_attempt',
        targetId: deviceId,
        outcome: 'denied',
      });
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: 'You do not own this device.' },
      });
    }

    db.revokeDevice(deviceId, request.authUser!.sub, reason);
    hub.disconnectDevice(deviceId, 4003, 'Device revoked');

    db.recordAudit({
      actorType: 'user',
      actorId: request.authUser!.sub,
      eventType: 'device_revoked',
      targetId: deviceId,
      outcome: 'allowed',
    });

    return reply.send({ ok: true, deviceId, revoked: true });
  });

  app.get('/api/v1/trust-links', { preHandler: requireAuth }, async (request) => {
    return { trustLinks: db.listTrustLinksForUser(request.authUser!.sub) };
  });

  app.post('/api/v1/trust-links/revoke', { preHandler: requireAuth }, async (request, reply) => {
    const body = request.body as { hostDeviceId?: string; clientDeviceId?: string } | undefined;
    if (!body?.hostDeviceId || !body?.clientDeviceId) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'hostDeviceId and clientDeviceId are required.' },
      });
    }
    const host = db.findDeviceById(body.hostDeviceId);
    const client = db.findDeviceById(body.clientDeviceId);
    const userId = request.authUser!.sub;
    if (
      host?.ownerUserId !== userId &&
      client?.ownerUserId !== userId &&
      request.authUser!.role !== 'admin'
    ) {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: 'Not authorized to revoke this trust link.' },
      });
    }

    db.revokeTrustLinkBetween(body.hostDeviceId, body.clientDeviceId);
    hub.sendToDevice(body.hostDeviceId, {
      type: 'revoke_peer',
      from: body.clientDeviceId,
      to: body.hostDeviceId,
      timestamp: Math.floor(Date.now() / 1000),
    });
    hub.sendToDevice(body.clientDeviceId, {
      type: 'revoke_peer',
      from: body.hostDeviceId,
      to: body.clientDeviceId,
      timestamp: Math.floor(Date.now() / 1000),
    });
    db.recordAudit({
      actorType: 'user',
      actorId: userId,
      eventType: 'trust_link_revoked',
      targetId: `${body.hostDeviceId}:${body.clientDeviceId}`,
      outcome: 'allowed',
    });
    return reply.send({ ok: true });
  });
}
