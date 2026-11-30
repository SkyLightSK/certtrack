import { z } from 'zod';
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE,
  MAX_FILES_PER_SUBMISSION,
  STORAGE_KEY_PATTERN,
} from './uploads';

export const RoleSchema = z.enum(['MEMBER', 'REVIEWER', 'ADMIN']);
export type Role = z.infer<typeof RoleSchema>;

/**
 * A requirement's status comes from its latest submission:
 * none -> NOT_STARTED, pending -> IN_REVIEW, then whatever the reviewer decided.
 */
export const RequirementStatusSchema = z.enum([
  'NOT_STARTED',
  'IN_REVIEW',
  'CHANGES_REQUESTED',
  'APPROVED',
]);
export type RequirementStatus = z.infer<typeof RequirementStatusSchema>;

export const LoginSchema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const SubmissionNoteSchema = z.object({
  note: z
    .string()
    .trim()
    .min(1, 'Describe what the evidence shows')
    .max(2000, 'Keep the note under 2000 characters'),
});
export type SubmissionNoteInput = z.infer<typeof SubmissionNoteSchema>;

const fileName = z.string().trim().min(1).max(255);

/** Step 1 of an upload: the files the browser is about to send. */
export const UploadRequestSchema = z.object({
  files: z
    .array(
      z.object({
        name: fileName,
        type: z.string().refine((type) => type in ALLOWED_MIME_TYPES, {
          error: "This file type isn't accepted",
        }),
        size: z.number().int().positive().max(MAX_FILE_SIZE, 'Each file must be 10 MB or smaller'),
      }),
    )
    .min(1, 'Attach at least one file')
    .max(MAX_FILES_PER_SUBMISSION, `Attach at most ${MAX_FILES_PER_SUBMISSION} files`),
});
export type UploadRequest = z.infer<typeof UploadRequestSchema>;

/** Step 3: the note plus the files that were uploaded in step 2. */
export const SubmissionSchema = SubmissionNoteSchema.extend({
  files: z
    .array(z.object({ key: z.string().regex(STORAGE_KEY_PATTERN), name: fileName }))
    .min(1, 'Attach at least one file')
    .max(MAX_FILES_PER_SUBMISSION, `Attach at most ${MAX_FILES_PER_SUBMISSION} files`)
    .refine((files) => new Set(files.map((f) => f.key)).size === files.length, {
      error: 'The same file is attached twice',
    }),
});
export type SubmissionInput = z.infer<typeof SubmissionSchema>;

const comment = z.string().trim().max(2000, 'Keep the comment under 2000 characters');

export const ReviewSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('APPROVE'), comment: comment.optional() }),
  z.object({
    decision: z.literal('REQUEST_CHANGES'),
    // The custom error also covers a missing comment, not just an empty one.
    comment: z
      .string({ error: 'Explain what needs to change' })
      .trim()
      .min(1, 'Explain what needs to change')
      .max(2000, 'Keep the comment under 2000 characters'),
  }),
]);
export type ReviewInput = z.infer<typeof ReviewSchema>;

export const RequirementFiltersSchema = z.object({
  status: RequirementStatusSchema.optional(),
  section: z.string().min(1).optional(),
  q: z.string().trim().max(100).optional(),
});
export type RequirementFilters = z.infer<typeof RequirementFiltersSchema>;

export const CreateUserSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(100),
  email: z.email('Enter a valid email'),
  role: RoleSchema,
  password: z.string().min(8, 'At least 8 characters').max(200),
});
export type CreateUserInput = z.infer<typeof CreateUserSchema>;

export const UpdateRoleSchema = z.object({ role: RoleSchema });
export type UpdateRoleInput = z.infer<typeof UpdateRoleSchema>;
