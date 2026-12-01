import path from 'node:path';
import cookieParser from 'cookie-parser';
import express, { type RequestHandler } from 'express';
import helmet from 'helmet';
import { activityRouter } from './activity/routes.js';
import { createRequireAuth } from './auth/middleware.js';
import { authRouter } from './auth/routes.js';
import { TokenService } from './auth/tokens.js';
import type { Config } from './config.js';
import type { PrismaClient } from './db.js';
import { demoRouter } from './demo/routes.js';
import { filesRouter } from './files/routes.js';
import type { FileStorage } from './files/storage.js';
import { errorHandler, notFoundHandler } from './http/error-handler.js';
import { requirementsRouter } from './requirements/routes.js';
import { reviewsRouter } from './reviews/routes.js';
import { usersRouter } from './users/routes.js';

export interface AppDeps {
  prisma: PrismaClient;
  storage: FileStorage;
  config: Config;
  tokens: TokenService;
  requireAuth: RequestHandler;
}

export function createApp({
  prisma,
  storage,
  config,
}: Pick<AppDeps, 'prisma' | 'storage' | 'config'>) {
  const tokens = new TokenService(config.JWT_SECRET);
  const deps: AppDeps = {
    prisma,
    storage,
    config,
    tokens,
    requireAuth: createRequireAuth(prisma, tokens),
  };

  const app = express();
  app.disable('x-powered-by');
  // Behind one proxy (Vercel, nginx): needed for secure cookies and per-IP rate limits.
  app.set('trust proxy', 1);
  // No upgrade-insecure-requests: the Docker setup runs on plain http, and Safari would
  // upgrade every request to https://localhost and load nothing.
  app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/health', async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok' });
  });

  app.use('/api', authRouter(deps), demoRouter(deps));
  app.use(
    '/api',
    deps.requireAuth,
    requirementsRouter(deps),
    reviewsRouter(deps),
    activityRouter(deps),
    usersRouter(deps),
    filesRouter(deps),
  );
  app.use('/api', notFoundHandler);

  // In production the server also serves the built client, so cookies stay
  // same-origin and there's no CORS to configure.
  if (config.CLIENT_DIST) {
    const dist = path.resolve(config.CLIENT_DIST);
    app.use(express.static(dist));
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
