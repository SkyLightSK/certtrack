import { Link, useParams } from 'react-router';
import type { Submission } from '@certtrack/shared';
import { ApiError } from '../api/client';
import { useRequirement } from '../api/hooks';
import { StatusBadge } from '../components/StatusBadge';
import { Card, EmptyState, ErrorMessage, Loading } from '../components/States';
import { TimeAgo } from '../components/TimeAgo';
import { useCurrentUser } from '../features/auth/guards';
import { ReviewForm } from '../features/requirements/ReviewForm';
import { SubmitEvidenceForm } from '../features/requirements/SubmitEvidenceForm';
import { fileSize } from '../lib/format';

export function RequirementPage() {
  const user = useCurrentUser();
  const { id = '' } = useParams();
  const requirement = useRequirement(id);

  if (requirement.isPending) return <Loading />;
  if (requirement.error instanceof ApiError && requirement.error.status === 404) {
    return (
      <EmptyState>
        This requirement doesn&apos;t exist.{' '}
        <Link to="/requirements" className="text-emerald-800 underline">
          Back to the list
        </Link>
      </EmptyState>
    );
  }
  if (requirement.isError) {
    return <ErrorMessage error={requirement.error} retry={() => void requirement.refetch()} />;
  }

  const r = requirement.data;
  const canSubmit =
    (user.role === 'MEMBER' || user.role === 'ADMIN') &&
    (r.status === 'NOT_STARTED' || r.status === 'CHANGES_REQUESTED');
  const canReview = user.role === 'REVIEWER' || user.role === 'ADMIN';

  return (
    <div className="space-y-6">
      <div>
        <Link to="/requirements" className="text-sm text-slate-500 hover:text-slate-800">
          ← Requirements
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">
            <span className="text-slate-400">{r.code}</span> {r.title}
          </h1>
          <StatusBadge status={r.status} />
        </div>
        <p className="mt-1 text-sm text-slate-500">{r.section.title}</p>
      </div>

      <Card className="space-y-4">
        <div>
          <h2 className="text-sm font-medium text-slate-500">Requirement</h2>
          <p className="mt-1">{r.description}</p>
        </div>
        <div>
          <h2 className="text-sm font-medium text-slate-500">Expected evidence</h2>
          <p className="mt-1">{r.guidance}</p>
        </div>
      </Card>

      {canSubmit && (
        <Card>
          <h2 className="mb-4 font-medium">
            {r.status === 'CHANGES_REQUESTED' ? 'Submit updated evidence' : 'Submit evidence'}
          </h2>
          <SubmitEvidenceForm requirementId={r.id} />
        </Card>
      )}

      <section>
        <h2 className="mb-3 font-medium">History</h2>
        {r.submissions.length === 0 ? (
          <EmptyState>No evidence has been submitted yet.</EmptyState>
        ) : (
          <ol className="space-y-4">
            {r.submissions.map((submission) => (
              <li key={submission.id}>
                <SubmissionCard
                  submission={submission}
                  reviewable={canReview && submission.status === 'PENDING'}
                  isOwn={submission.author.id === user.id}
                />
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

const OUTCOME: Record<Submission['status'], string> = {
  PENDING: 'Waiting for review',
  APPROVED: 'Approved',
  CHANGES_REQUESTED: 'Changes requested',
};

function SubmissionCard({
  submission,
  reviewable,
  isOwn,
}: {
  submission: Submission;
  reviewable: boolean;
  isOwn: boolean;
}) {
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <p>
          <span className="font-medium">{submission.author.name}</span>{' '}
          <span className="text-slate-500">
            submitted <TimeAgo iso={submission.createdAt} />
          </span>
        </p>
        <span className="text-slate-500">{OUTCOME[submission.status]}</span>
      </div>
      <p className="whitespace-pre-line text-sm">{submission.note}</p>
      <ul className="flex flex-wrap gap-2">
        {submission.files.map((file) => (
          <li key={file.id}>
            <a
              href={`/api/files/${file.id}`}
              className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-sm text-slate-700 hover:bg-slate-200"
            >
              {file.name} <span className="text-xs text-slate-500">{fileSize(file.size)}</span>
            </a>
          </li>
        ))}
      </ul>

      {submission.review && (
        <div
          className={`rounded-md p-3 text-sm ${
            submission.status === 'APPROVED' ? 'bg-emerald-50' : 'bg-rose-50'
          }`}
        >
          <p>
            <span className="font-medium">{submission.review.reviewer.name}</span>{' '}
            {submission.status === 'APPROVED' ? 'approved' : 'asked for changes'}{' '}
            <span className="text-slate-500">
              <TimeAgo iso={submission.review.reviewedAt} />
            </span>
          </p>
          {submission.review.comment && <p className="mt-1">{submission.review.comment}</p>}
        </div>
      )}

      {reviewable &&
        (isOwn ? (
          <p className="text-sm text-slate-500">
            Someone else has to review this one, since you submitted it.
          </p>
        ) : (
          <ReviewForm submissionId={submission.id} />
        ))}
    </Card>
  );
}
