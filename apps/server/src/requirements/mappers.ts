import type { RequirementDetail, RequirementListItem, Submission } from '@certtrack/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { requirementStatus } from './status.js';

export const submissionInclude = {
  author: { select: { id: true, name: true } },
  reviewer: { select: { id: true, name: true } },
  files: true,
} satisfies Prisma.SubmissionInclude;

type SubmissionRow = Prisma.SubmissionGetPayload<{ include: typeof submissionInclude }>;

export function toSubmission(row: SubmissionRow): Submission {
  return {
    id: row.id,
    status: row.status,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
    author: row.author,
    files: row.files.map((f) => ({
      id: f.id,
      name: f.originalName,
      size: f.size,
      mimeType: f.mimeType,
    })),
    review:
      row.reviewer && row.reviewedAt
        ? {
            reviewer: row.reviewer,
            comment: row.reviewComment,
            reviewedAt: row.reviewedAt.toISOString(),
          }
        : null,
  };
}

type RequirementRow = Prisma.RequirementGetPayload<{ include: { section: true } }> & {
  submissions: { status: SubmissionRow['status']; createdAt: Date; reviewedAt: Date | null }[];
};

/** `submissions` must be ordered newest first; only the first one is used. */
export function toListItem(row: RequirementRow): RequirementListItem {
  const latest = row.submissions[0];
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    section: { id: row.section.id, code: row.section.code, title: row.section.title },
    status: requirementStatus(latest),
    updatedAt: latest ? (latest.reviewedAt ?? latest.createdAt).toISOString() : null,
  };
}

export function toDetail(
  row: RequirementRow & { submissions: SubmissionRow[] },
): RequirementDetail {
  return {
    ...toListItem(row),
    description: row.description,
    guidance: row.guidance,
    submissions: row.submissions.map(toSubmission),
  };
}
