import { Router } from 'express';
import { ReviewSchema, type ReviewQueueItem } from '@certtrack/shared';
import type { AppDeps } from '../app.js';
import { currentUser, requireRole } from '../auth/middleware.js';
import { conflict, forbidden, notFound } from '../http/errors.js';
import { loadRequirementDetail } from '../requirements/routes.js';

export function reviewsRouter({ prisma }: AppDeps) {
  const router = Router();
  const reviewersOnly = requireRole('REVIEWER', 'ADMIN');

  // Oldest first: whoever has waited longest gets reviewed first.
  router.get('/reviews/queue', reviewersOnly, async (_req, res) => {
    const pending = await prisma.submission.findMany({
      where: { status: 'PENDING' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: {
        requirement: { select: { id: true, code: true, title: true } },
        author: { select: { id: true, name: true } },
        _count: { select: { files: true } },
      },
    });

    const items: ReviewQueueItem[] = pending.map((s) => ({
      submissionId: s.id,
      requirement: s.requirement,
      author: s.author,
      submittedAt: s.createdAt.toISOString(),
      fileCount: s._count.files,
    }));
    res.json(items);
  });

  router.post('/submissions/:id/review', reviewersOnly, async (req, res) => {
    const review = ReviewSchema.parse(req.body);
    const user = currentUser(req);
    const submissionId = req.params.id as string;

    const submission = await prisma.submission.findUnique({ where: { id: submissionId } });
    if (!submission) throw notFound('Submission not found');
    if (submission.authorId === user.id) throw forbidden("You can't review your own submission");

    const status = review.decision === 'APPROVE' ? 'APPROVED' : 'CHANGES_REQUESTED';

    await prisma.$transaction(async (tx) => {
      // Only a still-pending submission is updated, so if two reviewers click at
      // the same time the second one gets a 409 instead of overwriting the first.
      const { count } = await tx.submission.updateMany({
        where: { id: submissionId, status: 'PENDING' },
        data: {
          status,
          reviewerId: user.id,
          reviewComment: review.comment || null,
          reviewedAt: new Date(),
        },
      });
      if (count === 0) throw conflict('This submission has already been reviewed');

      await tx.activityEvent.create({
        data: {
          type: status,
          actorId: user.id,
          requirementId: submission.requirementId,
          submissionId,
        },
      });
    });

    res.json(await loadRequirementDetail(prisma, submission.requirementId));
  });

  return router;
}
