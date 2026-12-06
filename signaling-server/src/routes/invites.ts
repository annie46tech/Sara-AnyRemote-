import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ServerConfig } from '../config/env.js';
import { sha256Hex, toBase64Url } from '../crypto/identity.js';
import type { DatabaseStore } from '../db/database.js';
import { createAuthGuard } from '../plugins/authGuard.js';

const CreateInviteSchema = z.object({
  invitedEmail: z.string().email().max(200).optional(),
  roleGrant: z.enum(['user', 'tester']).default('tester'),
  maxUses: z.coerce.number().int().min(1).max(25).default(1),
  expiresInHours: z.coerce.number().min(1).max(720).default(72),
});

export function registerInviteRoutes(
  app: FastifyInstance,
  config: ServerConfig,
  db: DatabaseStore
): void {
  const requireAuth = createAuthGuard(config);

  const ensureOperator = (role: string) => role === 'admin' || role === 'developer';

  app.post('/api/v1/beta-invites', { preHandler: requireAuth }, async (request, reply) => {
    if (!ensureOperator(request.authUser!.role)) {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: 'Operator role required to issue beta invites.' },
      });
    }

    const parsed = CreateInviteSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Invalid beta invite parameters.' },
      });
    }

    const rawCode = `sara-beta-${toBase64Url(crypto.randomBytes(18))}`;
    const expiresAtIso = new Date(
      Date.now() + parsed.data.expiresInHours * 3600 * 1000
    ).toISOString();

    const invite = db.createBetaInvite({
      codeHash: sha256Hex(rawCode),
      invitedEmail: parsed.data.invitedEmail ?? null,
      roleGrant: parsed.data.roleGrant,
      maxUses: parsed.data.maxUses,
      expiresAtIso,
      createdByUserId: request.authUser!.sub,
    });

    db.recordAudit({
      actorType: 'user',
      actorId: request.authUser!.sub,
      eventType: 'beta_invite_created',
      targetId: invite.id,
      outcome: 'allowed',
      metadata: { maxUses: invite.maxUses, roleGrant: invite.roleGrant },
    });

    return reply.code(201).send({
      invite,
      inviteCode: rawCode,
    });
  });

  app.get('/api/v1/beta-invites', { preHandler: requireAuth }, async (request, reply) => {
    if (!ensureOperator(request.authUser!.role)) {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: 'Operator role required to view beta invites.' },
      });
    }
    return { invites: db.listBetaInvites(100) };
  });

  app.post<{ Params: { inviteId: string } }>(
    '/api/v1/beta-invites/:inviteId/revoke',
    { preHandler: requireAuth },
    async (request, reply) => {
      if (!ensureOperator(request.authUser!.role)) {
        return reply.code(403).send({
          error: { code: 'FORBIDDEN', message: 'Operator role required to revoke beta invites.' },
        });
      }
      const revoked = db.revokeBetaInvite(request.params.inviteId);
      if (!revoked) {
        return reply.code(404).send({
          error: { code: 'INVITE_NOT_FOUND', message: 'Active beta invite not found.' },
        });
      }
      db.recordAudit({
        actorType: 'user',
        actorId: request.authUser!.sub,
        eventType: 'beta_invite_revoked',
        targetId: request.params.inviteId,
        outcome: 'info',
      });
      return { ok: true, inviteId: request.params.inviteId };
    }
  );
}
