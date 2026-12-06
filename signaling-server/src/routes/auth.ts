import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ServerConfig } from '../config/env.js';
import type { DatabaseStore } from '../db/database.js';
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
});

const LoginBodySchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(128),
});

const RefreshBodySchema = z.object({
  refreshToken: z.string().min(16).max(256),
});

export function registerAuthRoutes(
  app: FastifyInstance,
  config: ServerConfig,
  db: DatabaseStore
): void {
  app.post('/api/v1/auth/register', async (request, reply) => {
    const parsed = RegisterBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Invalid registration fields.' },
      });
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
}
