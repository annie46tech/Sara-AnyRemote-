import type { FastifyReply, FastifyRequest } from 'fastify';
import { verifyJwt, type JwtClaims } from '../crypto/identity.js';
import type { ServerConfig } from '../config/env.js';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: JwtClaims;
  }
}

export function createAuthGuard(config: ServerConfig) {
  return async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const header = request.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      reply.code(401).send({
        error: { code: 'UNAUTHORIZED', message: 'Missing or invalid Authorization header.' },
      });
      return;
    }
    const token = header.slice('Bearer '.length).trim();
    const claims = verifyJwt(token, config.jwtSecret);
    if (!claims) {
      reply.code(401).send({
        error: { code: 'INVALID_TOKEN', message: 'Access token is invalid or expired.' },
      });
      return;
    }
    request.authUser = claims;
  };
}
