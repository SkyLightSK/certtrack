import { describe, expect, it } from 'vitest';
import { canSubmitEvidence, requirementStatus, summarizeProgress } from './status.js';

describe('requirementStatus', () => {
  it('is NOT_STARTED without submissions', () => {
    expect(requirementStatus(undefined)).toBe('NOT_STARTED');
  });

  it('follows the latest submission', () => {
    expect(requirementStatus({ status: 'PENDING' })).toBe('IN_REVIEW');
    expect(requirementStatus({ status: 'APPROVED' })).toBe('APPROVED');
    expect(requirementStatus({ status: 'CHANGES_REQUESTED' })).toBe('CHANGES_REQUESTED');
  });
});

describe('canSubmitEvidence', () => {
  it('allows evidence before the first review and after changes were requested', () => {
    expect(canSubmitEvidence('NOT_STARTED')).toBe(true);
    expect(canSubmitEvidence('CHANGES_REQUESTED')).toBe(true);
  });

  it('blocks evidence while in review and once approved', () => {
    expect(canSubmitEvidence('IN_REVIEW')).toBe(false);
    expect(canSubmitEvidence('APPROVED')).toBe(false);
  });
});

describe('summarizeProgress', () => {
  const sections = [
    { id: 's1', code: 'EN', title: 'Energy' },
    { id: 's2', code: 'WA', title: 'Waste' },
  ];

  it('counts statuses overall and approvals per section', () => {
    const progress = summarizeProgress(sections, [
      { sectionId: 's1', status: 'APPROVED' },
      { sectionId: 's1', status: 'IN_REVIEW' },
      { sectionId: 's2', status: 'APPROVED' },
      { sectionId: 's2', status: 'NOT_STARTED' },
      { sectionId: 's2', status: 'CHANGES_REQUESTED' },
    ]);

    expect(progress.total).toBe(5);
    expect(progress.byStatus).toEqual({
      NOT_STARTED: 1,
      IN_REVIEW: 1,
      CHANGES_REQUESTED: 1,
      APPROVED: 2,
    });
    expect(progress.sections.map((s) => [s.code, s.approved, s.total])).toEqual([
      ['EN', 1, 2],
      ['WA', 1, 3],
    ]);
  });

  it('keeps sections without requirements', () => {
    const progress = summarizeProgress(sections, []);
    expect(progress.sections[1]).toMatchObject({ code: 'WA', total: 0, approved: 0 });
  });
});
