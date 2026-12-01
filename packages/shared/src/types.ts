import type { RequirementStatus, Role } from './schemas';

// Response shapes of the API. Dates are ISO strings.

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

/** GET /api/auth/session: user is null when nobody is logged in. */
export interface Session {
  user: User | null;
  /** The public demo, where the app logs visitors in instead of showing a login form. */
  demo: boolean;
}

export interface EvidenceFile {
  id: string;
  name: string;
  size: number;
  mimeType: string;
}

/** Where the browser sends one file: our API locally, Vercel Blob in production. */
export interface UploadTarget {
  key: string;
  url: string;
}

export type SubmissionStatus = 'PENDING' | 'APPROVED' | 'CHANGES_REQUESTED';

export interface Submission {
  id: string;
  status: SubmissionStatus;
  note: string;
  createdAt: string;
  author: Pick<User, 'id' | 'name'>;
  files: EvidenceFile[];
  review: {
    reviewer: Pick<User, 'id' | 'name'>;
    comment: string | null;
    reviewedAt: string;
  } | null;
}

export interface RequirementListItem {
  id: string;
  code: string;
  title: string;
  section: { id: string; code: string; title: string };
  status: RequirementStatus;
  updatedAt: string | null;
}

export interface RequirementDetail extends RequirementListItem {
  description: string;
  guidance: string;
  /** Newest first */
  submissions: Submission[];
}

export interface SectionProgress {
  id: string;
  code: string;
  title: string;
  total: number;
  approved: number;
}

export interface Progress {
  total: number;
  byStatus: Record<RequirementStatus, number>;
  sections: SectionProgress[];
}

export interface ReviewQueueItem {
  submissionId: string;
  requirement: Pick<RequirementListItem, 'id' | 'code' | 'title'>;
  author: Pick<User, 'id' | 'name'>;
  submittedAt: string;
  fileCount: number;
}

export type ActivityType = 'SUBMITTED' | 'APPROVED' | 'CHANGES_REQUESTED';

export interface ActivityEvent {
  id: string;
  type: ActivityType;
  createdAt: string;
  actor: Pick<User, 'id' | 'name'>;
  requirement: Pick<RequirementListItem, 'id' | 'code' | 'title'>;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface ApiErrorBody {
  error: string;
  details?: { field: string; message: string }[];
}
