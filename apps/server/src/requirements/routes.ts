import { Router } from 'express';
import { RequirementFiltersSchema, SubmissionNoteSchema } from '@certtrack/shared';
import type { AppDeps } from '../app.js';
import { currentUser, requireRole } from '../auth/middleware.js';
import type { PrismaClient } from '../db.js';
import { badRequest, conflict, notFound } from '../http/errors.js';
import { submissionInclude, toDetail, toListItem } from './mappers.js';
import { canSubmitEvidence, requirementStatus, summarizeProgress } from './status.js';

export const latestSubmission = {
  orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }],
  take: 1,
  select: { status: true, createdAt: true, reviewedAt: true },
};

export async function loadRequirementDetail(prisma: PrismaClient, id: string) {
  const row = await prisma.requirement.findUnique({
    where: { id },
    include: {
      section: true,
      submissions: {
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: submissionInclude,
      },
    },
  });
  if (!row) throw notFound('Requirement not found');
  return toDetail(row);
}

export function requirementsRouter({ prisma, storage }: AppDeps) {
  const router = Router();

  router.get('/requirements', async (req, res) => {
    const { status, section, q } = RequirementFiltersSchema.parse(req.query);

    const rows = await prisma.requirement.findMany({
      where: {
        ...(section && { section: { code: section } }),
        ...(q && {
          OR: [
            { code: { contains: q, mode: 'insensitive' } },
            { title: { contains: q, mode: 'insensitive' } },
          ],
        }),
      },
      include: { section: true, submissions: latestSubmission },
      orderBy: [{ section: { position: 'asc' } }, { position: 'asc' }],
    });

    // Status is derived from the latest submission, so it's filtered after the query.
    const items = rows.map(toListItem);
    res.json(status ? items.filter((item) => item.status === status) : items);
  });

  router.get('/requirements/:id', async (req, res) => {
    res.json(await loadRequirementDetail(prisma, req.params.id));
  });

  router.post(
    '/requirements/:id/submissions',
    requireRole('MEMBER', 'ADMIN'),
    storage.uploadMiddleware(),
    async (req, res) => {
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      const requirementId = req.params.id as string;
      const user = currentUser(req);

      try {
        const { note } = SubmissionNoteSchema.parse(req.body);
        if (files.length === 0) throw badRequest('Attach at least one file');

        await prisma.$transaction(async (tx) => {
          // Lock the requirement so two people submitting at once can't both
          // get past the status check.
          const locked = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM "Requirement" WHERE id = ${requirementId} FOR UPDATE`;
          if (locked.length === 0) throw notFound('Requirement not found');

          const latest = await tx.submission.findFirst({
            where: { requirementId },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          });
          if (!canSubmitEvidence(requirementStatus(latest ?? undefined))) {
            throw conflict('This requirement is already in review or approved');
          }

          const submission = await tx.submission.create({
            data: {
              requirementId,
              authorId: user.id,
              note,
              files: {
                create: files.map((f) => ({
                  originalName: f.originalname,
                  storedName: f.filename,
                  mimeType: f.mimetype,
                  size: f.size,
                })),
              },
            },
          });
          await tx.activityEvent.create({
            data: {
              type: 'SUBMITTED',
              actorId: user.id,
              requirementId,
              submissionId: submission.id,
            },
          });
        });
      } catch (err) {
        await storage.remove(files.map((f) => f.filename));
        throw err;
      }

      res.status(201).json(await loadRequirementDetail(prisma, requirementId));
    },
  );

  router.get('/progress', async (_req, res) => {
    const [sections, requirements] = await Promise.all([
      prisma.section.findMany({
        orderBy: { position: 'asc' },
        select: { id: true, code: true, title: true },
      }),
      prisma.requirement.findMany({
        select: { sectionId: true, submissions: latestSubmission },
      }),
    ]);

    const statuses = requirements.map((r) => ({
      sectionId: r.sectionId,
      status: requirementStatus(r.submissions[0]),
    }));
    res.json(summarizeProgress(sections, statuses));
  });

  return router;
}
