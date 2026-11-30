import { Router, type CookieOptions } from 'express';
import rateLimit from 'express-rate-limit';
import { LoginSchema, type User } from '@certtrack/shared';
import type { AppDeps } from '../app.js';
import { unauthorized } from '../http/errors.js';
import { currentUser } from './middleware.js';
import { hashPassword, verifyPassword } from './passwords.js';
import { SESSION_COOKIE, SESSION_TTL_SECONDS } from './tokens.js';

export function authRouter({ prisma, tokens, config, requireAuth }: AppDeps) {
  const router = Router();

  const cookieOptions: CookieOptions = {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.NODE_ENV === 'production',
    path: '/',
  };

  // Compared against when the email doesn't exist, so a wrong email takes as long
  // as a wrong password and doesn't reveal which accounts exist.
  const dummyHash = hashPassword('not-a-real-password');

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.NODE_ENV === 'test' ? 1000 : 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many login attempts, try again in a few minutes' },
  });

  router.post('/auth/login', loginLimiter, async (req, res) => {
    const { email, password } = LoginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });

    const valid = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));
    if (!user || !valid) throw unauthorized('Wrong email or password');

    const token = await tokens.sign({ userId: user.id, role: user.role });
    res.cookie(SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_TTL_SECONDS * 1000 });

    const body: User = { id: user.id, name: user.name, email: user.email, role: user.role };
    res.json(body);
  });

  router.post('/auth/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE, cookieOptions);
    res.status(204).end();
  });

  router.get('/auth/me', requireAuth, (req, res) => {
    res.json(currentUser(req));
  });

  return router;
}
