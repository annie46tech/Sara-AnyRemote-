import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ServerConfig } from '../config/env.js';
import type { DatabaseStore, UserRole } from '../db/database.js';
import type { ServerMetrics } from '../monitoring/metrics.js';
import type { SignalingHub } from '../ws/signalingHub.js';
import {
  hashPassword,
  sha256Hex,
  signJwt,
  toBase64Url,
  verifyPassword,
} from '../crypto/identity.js';
import { createAuthGuard } from '../plugins/authGuard.js';

const RegisterBodySchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(10).max(128),
  displayName: z.string().min(2).max(80),
  inviteCode: z.string().min(8).max(128).optional(),
});

const LoginBodySchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(128),
});

const RefreshBodySchema = z.object({
  refreshToken: z.string().min(16).max(256),
});

const DeleteAccountBodySchema = z.object({
  password: z.string().min(1).max(128),
});

const AdminRevokeUserSchema = z.object({
  reason: z.string().min(2).max(200).default('Revoked by administrator'),
});

export function registerAuthRoutes(
  app: FastifyInstance,
  config: ServerConfig,
  db: DatabaseStore,
  metrics?: ServerMetrics,
  hub?: SignalingHub
): void {
  app.post('/api/v1/auth/register', async (request, reply) => {
    const parsed = RegisterBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Invalid registration fields.' },
      });
    }

    let grantedRole: UserRole = 'user';
    if (config.registrationMode === 'invite_only') {
      const rawInvite = parsed.data.inviteCode?.trim();
      if (!rawInvite) {
        if (metrics) metrics.inviteRejectionsTotal++;
        db.recordAudit({
          actorType: 'user',
          actorId: 'anonymous',
          eventType: 'invite_missing',
          outcome: 'denied',
        });
        return reply.code(403).send({
          error: {
            code: 'INVITE_REQUIRED',
            message: 'Private beta registration requires a valid invitation code.',
          },
        });
      }

      const consumed = db.consumeBetaInvite(sha256Hex(rawInvite), parsed.data.email);
      if (!consumed.ok) {
        if (metrics) metrics.inviteRejectionsTotal++;
        db.recordAudit({
          actorType: 'user',
          actorId: 'anonymous',
          eventType: 'invite_rejected',
          outcome: 'denied',
          metadata: { reason: consumed.reason },
        });
        return reply.code(403).send({
          error: {
            code: 'INVITE_INVALID',
            message: 'Invitation code is invalid, expired, revoked, or does not match this account.',
          },
        });
      }
      grantedRole = consumed.roleGrant;
    }

    const existing = db.findUserByEmail(parsed.data.email);
    if (existing) {
      return reply.code(409).send({
        error: { code: 'EMAIL_EXISTS', message: 'An account with this email already exists.' },
      });
    }

    const user = db.createUser({
      email: parsed.data.email,
      passwordHash: hashPassword(parsed.data.password),
      displayName: parsed.data.displayName,
      role: grantedRole,
    });

    const accessToken = signJwt({ sub: user.id, role: user.role }, config.jwtSecret, 900);
    const refreshToken = toBase64Url(crypto.randomBytes(32));
    const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
    db.createRefreshSession(user.id, sha256Hex(refreshToken), expiresAt);

    db.recordAudit({
      actorType: 'user',
      actorId: user.id,
      eventType: 'user_registered',
      outcome: 'allowed',
    });

    return reply.code(201).send({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
      },
      accessToken,
      refreshToken,
      expiresInSeconds: 900,
    });
  });

  app.post('/api/v1/auth/login', async (request, reply) => {
    const parsed = LoginBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Email and password are required.' },
      });
    }

    const user = db.findUserByEmail(parsed.data.email);
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      if (metrics) metrics.authFailuresTotal++;
      db.recordAudit({
        actorType: 'user',
        actorId: parsed.data.email.toLowerCase(),
        eventType: 'user_login_failed',
        outcome: 'denied',
      });
      return reply.code(401).send({
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' },
      });
    }

    const accessToken = signJwt({ sub: user.id, role: user.role }, config.jwtSecret, 900);
    const refreshToken = toBase64Url(crypto.randomBytes(32));
    const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
    db.createRefreshSession(user.id, sha256Hex(refreshToken), expiresAt);

    db.recordAudit({
      actorType: 'user',
      actorId: user.id,
      eventType: 'user_logged_in',
      outcome: 'allowed',
    });

    return reply.send({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
      },
      accessToken,
      refreshToken,
      expiresInSeconds: 900,
    });
  });

  app.post('/api/v1/auth/refresh', async (request, reply) => {
    const parsed = RefreshBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Refresh token required.' },
      });
    }

    const oldHash = sha256Hex(parsed.data.refreshToken);
    const nextRefresh = toBase64Url(crypto.randomBytes(32));
    const nextExpires = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
    const rotated = db.rotateRefreshSession(oldHash, sha256Hex(nextRefresh), nextExpires);

    if (!rotated) {
      return reply.code(401).send({
        error: { code: 'INVALID_REFRESH', message: 'Refresh token is invalid or revoked.' },
      });
    }

    const user = db.findUserById(rotated.userId);
    if (!user) {
      return reply.code(401).send({
        error: { code: 'USER_NOT_FOUND', message: 'Account is disabled or unavailable.' },
      });
    }

    const accessToken = signJwt({ sub: user.id, role: user.role }, config.jwtSecret, 900);
    return reply.send({
      accessToken,
      refreshToken: nextRefresh,
      expiresInSeconds: 900,
    });
  });

  const requireAuth = createAuthGuard(config);

  app.get('/api/v1/auth/me', { preHandler: requireAuth }, async (request, reply) => {
    const user = db.findUserById(request.authUser!.sub);
    if (!user) {
      return reply.code(401).send({
        error: { code: 'USER_NOT_FOUND', message: 'User account not found or disabled.' },
      });
    }
    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
      },
      sessionExpiresAtUnix: request.authUser!.exp,
    };
  });

  app.post('/api/v1/auth/logout', async (request, reply) => {
    const parsed = RefreshBodySchema.safeParse(request.body);
    if (parsed.success) {
      db.revokeRefreshSession(sha256Hex(parsed.data.refreshToken));
    }
    return reply.send({ ok: true });
  });

  app.get('/api/v1/auth/export', { preHandler: requireAuth }, async (request, reply) => {
    const bundle = db.exportUserData(request.authUser!.sub);
    if (!bundle) {
      return reply.code(404).send({
        error: { code: 'USER_NOT_FOUND', message: 'User account not found or deleted.' },
      });
    }
    db.recordAudit({
      actorType: 'user',
      actorId: request.authUser!.sub,
      eventType: 'user_data_exported',
      targetId: request.authUser!.sub,
      outcome: 'allowed',
    });
    return reply.send(bundle);
  });

  app.delete('/api/v1/auth/account', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = DeleteAccountBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Current password is required to delete account.' },
      });
    }

    const user = db.findUserById(request.authUser!.sub);
    if (!user) {
      return reply.code(404).send({
        error: { code: 'USER_NOT_FOUND', message: 'User account not found or already deleted.' },
      });
    }

    const passwordValid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!passwordValid) {
      return reply.code(403).send({
        error: { code: 'INVALID_PASSWORD', message: 'Incorrect password.' },
      });
    }

    const result = db.deleteUserAccount(user.id);
    for (const deviceId of result.revokedDeviceIds) {
      hub?.disconnectDevice(deviceId, 4003, 'Account deleted');
    }

    return reply.send({
      ok: true,
      revokedDevices: result.revokedDeviceIds.length,
    });
  });

  app.post(
    '/api/v1/admin/users/:userId/revoke',
    { preHandler: requireAuth },
    async (request, reply) => {
      if (request.authUser!.role !== 'admin') {
        db.recordAudit({
          actorType: 'user',
          actorId: request.authUser!.sub,
          eventType: 'unauthorized_user_revoke_attempt',
          targetId: (request.params as { userId: string }).userId,
          outcome: 'denied',
        });
        return reply.code(403).send({
          error: { code: 'FORBIDDEN', message: 'Administrator role required to revoke user accounts.' },
        });
      }

      const { userId } = request.params as { userId: string };
      if (userId === request.authUser!.sub) {
        return reply.code(400).send({
          error: { code: 'SELF_REVOKE_DISALLOWED', message: 'Administrators cannot revoke their own account via admin endpoint.' },
        });
      }

      const parsed = AdminRevokeUserSchema.safeParse(request.body ?? {});
      const reason = parsed.success ? parsed.data.reason : 'Revoked by administrator';

      const result = db.revokeUserAccount(userId, request.authUser!.sub, reason);
      if (!result.revoked) {
        return reply.code(404).send({
          error: { code: 'USER_NOT_FOUND', message: 'Active user account not found.' },
        });
      }

      for (const deviceId of result.revokedDeviceIds) {
        hub?.disconnectDevice(deviceId, 4003, 'Account revoked by administrator');
      }

      return reply.send({
        ok: true,
        userId,
        revoked: true,
        revokedDevices: result.revokedDeviceIds.length,
      });
    }
  );
}
