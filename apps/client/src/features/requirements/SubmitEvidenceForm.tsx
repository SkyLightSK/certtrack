import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE,
  MAX_FILES_PER_SUBMISSION,
  SubmissionNoteSchema,
  type SubmissionNoteInput,
} from '@certtrack/shared';
import { useSubmitEvidence } from '../../api/hooks';
import { ErrorMessage } from '../../components/States';
import { fileSize } from '../../lib/format';

/** The same limits the server enforces, checked up front so nobody waits for a big upload to fail. */
export function checkFiles(files: File[]): string | null {
  if (files.length === 0) return 'Attach at least one file';
  if (files.length > MAX_FILES_PER_SUBMISSION)
    return `Attach at most ${MAX_FILES_PER_SUBMISSION} files`;
  for (const file of files) {
    if (!(file.type in ALLOWED_MIME_TYPES)) return `${file.name}: this file type isn't accepted`;
    if (file.size > MAX_FILE_SIZE) return `${file.name} is larger than ${fileSize(MAX_FILE_SIZE)}`;
  }
  return null;
}

const ACCEPT = Object.keys(ALLOWED_MIME_TYPES).join(',');
const ACCEPTED_NAMES = Object.values(ALLOWED_MIME_TYPES).join(', ');

export function SubmitEvidenceForm({ requirementId }: { requirementId: string }) {
  const submit = useSubmitEvidence(requirementId);
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SubmissionNoteInput>({ resolver: zodResolver(SubmissionNoteSchema) });

  const onSubmit = handleSubmit(({ note }) => {
    const problem = checkFiles(files);
    setFileError(problem);
    if (problem) return;

    submit.mutate(
      { note, files },
      {
        onSuccess: () => {
          reset();
          setFiles([]);
        },
      },
    );
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor="note" className="block text-sm font-medium text-slate-700">
          What does this evidence show?
        </label>
        <textarea
          id="note"
          rows={3}
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          aria-invalid={Boolean(errors.note)}
          {...register('note')}
        />
        {errors.note && <p className="mt-1 text-sm text-rose-700">{errors.note.message}</p>}
      </div>

      <div>
        <label htmlFor="files" className="block text-sm font-medium text-slate-700">
          Files
        </label>
        <input
          id="files"
          type="file"
          multiple
          accept={ACCEPT}
          onChange={(e) => {
            setFiles(Array.from(e.target.files ?? []));
            setFileError(null);
          }}
          className="mt-1 block text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium"
        />
        <p className="mt-1 text-xs text-slate-500">
          {ACCEPTED_NAMES}. Up to {MAX_FILES_PER_SUBMISSION} files, {fileSize(MAX_FILE_SIZE)} each.
        </p>
        {fileError && <p className="mt-1 text-sm text-rose-700">{fileError}</p>}
      </div>

      {submit.isError && <ErrorMessage error={submit.error} />}

      <button
        type="submit"
        disabled={submit.isPending}
        className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
      >
        {submit.isPending ? 'Uploading…' : 'Submit for review'}
      </button>
    </form>
  );
}
