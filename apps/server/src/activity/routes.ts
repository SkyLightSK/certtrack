import { Router } from 'express';
import type { ActivityEvent, Page } from '@certtrack/shared';
import { z } from 'zod';
import type { AppDeps } from '../app.js';

const query = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().min(1).optional(),
});

export function activityRouter({ prisma }: AppDeps) {
  const router = Router();

  router.get('/activity', async (req, res) => {
    const { limit, cursor } = query.parse(req.query);

    const rows = await prisma.activityEvent.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      include: {
        actor: { select: { id: true, name: true } },
        requirement: { select: { id: true, code: true, title: true } },
      },
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const page: Page<ActivityEvent> = {
      items: items.map((e) => ({
        id: e.id,
        type: e.type,
        createdAt: e.createdAt.toISOString(),
        actor: e.actor,
        requirement: e.requirement,
      })),
      nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null,
    };
    res.json(page);
  });

  return router;
}
