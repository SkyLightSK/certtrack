import { Link } from 'react-router';
import type { ActivityEvent } from '@certtrack/shared';
import { useActivity, useProgress, useReviewQueue } from '../api/hooks';
import { ProgressBar } from '../components/ProgressBar';
import { Card, EmptyState, ErrorMessage, Loading } from '../components/States';
import { useCurrentUser } from '../features/auth/guards';
import { TimeAgo } from '../components/TimeAgo';
import { percent } from '../lib/format';
import { STATUS_LABEL, STATUS_ORDER } from '../lib/status';

export function DashboardPage() {
  const user = useCurrentUser();
  const progress = useProgress();
  const canReview = user.role === 'REVIEWER' || user.role === 'ADMIN';

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Green Office Standard</h1>

      {canReview && <ReviewBanner />}

      {progress.isPending && <Loading />}
      {progress.isError && (
        <ErrorMessage error={progress.error} retry={() => void progress.refetch()} />
      )}
      {progress.data && (
        <>
          <Card>
            <div className="flex items-baseline justify-between">
              <h2 className="font-medium">Overall progress</h2>
              <span className="text-sm text-slate-500">
                {progress.data.byStatus.APPROVED} of {progress.data.total} requirements approved
              </span>
            </div>
            <p className="mt-2 text-4xl font-semibold text-emerald-700">
              {percent(progress.data.byStatus.APPROVED, progress.data.total)}%
            </p>
            <div className="mt-3">
              <ProgressBar
                value={progress.data.byStatus.APPROVED}
                max={progress.data.total}
                label="Overall progress"
              />
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {STATUS_ORDER.map((status) => (
                <Link
                  key={status}
                  to={`/requirements?status=${status}`}
                  className="rounded-lg border border-slate-200 p-3 hover:border-emerald-300"
                >
                  <dt className="text-xs text-slate-500">{STATUS_LABEL[status]}</dt>
                  <dd className="text-xl font-semibold">{progress.data.byStatus[status]}</dd>
                </Link>
              ))}
            </dl>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <h2 className="font-medium">By section</h2>
              <ul className="mt-4 space-y-4">
                {progress.data.sections.map((section) => (
                  <li key={section.id}>
                    <div className="mb-1 flex justify-between text-sm">
                      <Link
                        to={`/requirements?section=${section.code}`}
                        className="font-medium hover:text-emerald-800"
                      >
                        {section.code} · {section.title}
                      </Link>
                      <span className="text-slate-500">
                        {section.approved}/{section.total}
                      </span>
                    </div>
                    <ProgressBar
                      value={section.approved}
                      max={section.total}
                      label={`${section.title} progress`}
                    />
                  </li>
                ))}
              </ul>
            </Card>
            <RecentActivity />
          </div>
        </>
      )}
    </div>
  );
}

function ReviewBanner() {
  const queue = useReviewQueue();
  const count = queue.data?.length ?? 0;
  if (count === 0) return null;
  return (
    <Link
      to="/review"
      className="block rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100"
    >
      {count === 1 ? '1 submission is' : `${count} submissions are`} waiting for review →
    </Link>
  );
}

const ACTIVITY_TEXT: Record<ActivityEvent['type'], string> = {
  SUBMITTED: 'submitted evidence for',
  APPROVED: 'approved',
  CHANGES_REQUESTED: 'asked for changes on',
};

function RecentActivity() {
  const activity = useActivity();
  const events = activity.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <Card>
      <h2 className="font-medium">Recent activity</h2>
      {activity.isPending && <Loading />}
      {activity.isError && <ErrorMessage error={activity.error} />}
      {activity.isSuccess && events.length === 0 && (
        <div className="mt-4">
          <EmptyState>Nothing has happened yet.</EmptyState>
        </div>
      )}
      <ul className="mt-4 space-y-3">
        {events.map((event) => (
          <li key={event.id} className="text-sm">
            <span className="font-medium">{event.actor.name}</span> {ACTIVITY_TEXT[event.type]}{' '}
            <Link
              to={`/requirements/${event.requirement.id}`}
              className="text-emerald-800 hover:underline"
            >
              {event.requirement.code} {event.requirement.title}
            </Link>
            <span className="text-slate-400">
              {' · '}
              <TimeAgo iso={event.createdAt} />
            </span>
          </li>
        ))}
      </ul>
      {activity.hasNextPage && (
        <button
          type="button"
          onClick={() => void activity.fetchNextPage()}
          disabled={activity.isFetchingNextPage}
          className="mt-4 text-sm font-medium text-emerald-800 hover:underline"
        >
          {activity.isFetchingNextPage ? 'Loading…' : 'Show older'}
        </button>
      )}
    </Card>
  );
}
