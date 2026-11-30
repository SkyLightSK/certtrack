import type { Progress, RequirementStatus, SubmissionStatus } from '@certtrack/shared';

const STATUS_BY_SUBMISSION: Record<SubmissionStatus, RequirementStatus> = {
  PENDING: 'IN_REVIEW',
  APPROVED: 'APPROVED',
  CHANGES_REQUESTED: 'CHANGES_REQUESTED',
};

export function requirementStatus(latest?: { status: SubmissionStatus }): RequirementStatus {
  return latest ? STATUS_BY_SUBMISSION[latest.status] : 'NOT_STARTED';
}

/** New evidence makes sense before the first review round and after changes were asked for. */
export function canSubmitEvidence(status: RequirementStatus): boolean {
  return status === 'NOT_STARTED' || status === 'CHANGES_REQUESTED';
}

export function summarizeProgress(
  sections: { id: string; code: string; title: string }[],
  requirements: { sectionId: string; status: RequirementStatus }[],
): Progress {
  const byStatus: Progress['byStatus'] = {
    NOT_STARTED: 0,
    IN_REVIEW: 0,
    CHANGES_REQUESTED: 0,
    APPROVED: 0,
  };
  for (const r of requirements) byStatus[r.status]++;

  return {
    total: requirements.length,
    byStatus,
    sections: sections.map((section) => {
      const inSection = requirements.filter((r) => r.sectionId === section.id);
      return {
        ...section,
        total: inSection.length,
        approved: inSection.filter((r) => r.status === 'APPROVED').length,
      };
    }),
  };
}
