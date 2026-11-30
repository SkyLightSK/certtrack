import type { Request, RequestHandler } from 'express';
import type { Role, User } from '@certtrack/shared';
import type { PrismaClient } from '../db.js';
import { forbidden, unauthorized } from '../http/errors.js';
import { SESSION_COOKIE, type TokenService } from './tokens.js';

/** The user behind the session cookie, or null. */
export async function sessionUser(
  req: Request,
  prisma: PrismaClient,
  tokens: TokenService,
): Promise<User | null> {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  const claims = typeof token === 'string' ? await tokens.verify(token) : null;
  if (!claims) return null;

  // Load the user on every request, so a changed role or a deleted account
  // takes effect right away instead of when the token expires.
  return prisma.user.findUnique({
    where: { id: claims.userId },
    select: { id: true, name: true, email: true, role: true },
  });
}

export function createRequireAuth(prisma: PrismaClient, tokens: TokenService): RequestHandler {
  return async (req, _res, next) => {
    const user = await sessionUser(req, prisma, tokens);
    if (!user) throw unauthorized();
    req.user = user;
    next();
  };
}

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) throw forbidden();
    next();
  };
}

/** For handlers behind requireAuth. */
export function currentUser(req: Request): User {
  if (!req.user) throw unauthorized();
  return req.user;
}
