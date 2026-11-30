import { Router } from 'express';
import type { AppDeps } from '../app.js';
import { unauthorized } from '../http/errors.js';
import { seedDemoData } from './seed.js';

/**
 * The public demo hands out an admin login, so every night Vercel Cron puts the data
 * back to how it started. Only exists when CRON_SECRET is set.
 */
export function demoRouter({ prisma, storage, config }: AppDeps) {
  const router = Router();
  if (!config.CRON_SECRET) return router;

  router.get('/cron/reset-demo', async (req, res) => {
    if (req.get('authorization') !== `Bearer ${config.CRON_SECRET}`) throw unauthorized();
    res.json(await seedDemoData(prisma, storage));
  });

  return router;
}
