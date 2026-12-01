import { Router, type CookieOptions, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { LoginSchema, type Session, type User } from '@certtrack/shared';
import type { AppDeps } from '../app.js';
import { DEMO_MEMBER_EMAIL } from '../demo/seed.js';
import { notFound, unauthorized } from '../http/errors.js';
import { sessionUser } from './middleware.js';
import { hashPassword, verifyPassword } from './passwords.js';
import { SESSION_COOKIE, SESSION_TTL_SECONDS } from './tokens.js';

export function authRouter({ prisma, tokens, config }: AppDeps) {
  const router = Router();

  // Secure only over https (behind Vercel too, via trust proxy). The Docker setup is plain
  // http, where Safari never sends a Secure cookie back and the session would be lost.
  const cookieOptions = (req: Request): CookieOptions => ({
    httpOnly: true,
    sameSite: 'strict',
    secure: req.secure,
    path: '/',
  });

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

  async function startSession(req: Request, res: Response, user: User): Promise<User> {
    const token = await tokens.sign({ userId: user.id, role: user.role });
    res.cookie(SESSION_COOKIE, token, {
      ...cookieOptions(req),
      maxAge: SESSION_TTL_SECONDS * 1000,
    });
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }

  router.post('/auth/login', loginLimiter, async (req, res) => {
    const { email, password } = LoginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });

    const valid = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));
    if (!user || !valid) throw unauthorized('Wrong email or password');

    res.json(await startSession(req, res, user));
  });

  // Lets anyone in without a password, so it only exists on the public demo.
  if (config.DEMO_MODE) {
    router.post('/auth/demo', async (req, res) => {
      const user = await prisma.user.findUnique({ where: { email: DEMO_MEMBER_EMAIL } });
      if (!user) throw notFound('The demo data is missing, run the seed');
      res.json(await startSession(req, res, user));
    });
  }

  router.post('/auth/logout', (req, res) => {
    res.clearCookie(SESSION_COOKIE, cookieOptions(req));
    res.status(204).end();
  });

  // Answers 200 either way: "not logged in" is a normal state for the app, not an error.
  router.get('/auth/session', async (req, res) => {
    const session: Session = {
      user: await sessionUser(req, prisma, tokens),
      demo: config.DEMO_MODE,
    };
    res.json(session);
  });

  return router;
}
