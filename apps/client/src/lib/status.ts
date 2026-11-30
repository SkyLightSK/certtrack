import type { RequirementStatus, Role } from '@certtrack/shared';

export const STATUS_LABEL: Record<RequirementStatus, string> = {
  NOT_STARTED: 'Not started',
  IN_REVIEW: 'In review',
  CHANGES_REQUESTED: 'Changes requested',
  APPROVED: 'Approved',
};

export const STATUS_ORDER: RequirementStatus[] = [
  'NOT_STARTED',
  'CHANGES_REQUESTED',
  'IN_REVIEW',
  'APPROVED',
];

export const ROLE_LABEL: Record<Role, string> = {
  MEMBER: 'Member',
  REVIEWER: 'Reviewer',
  ADMIN: 'Admin',
};
