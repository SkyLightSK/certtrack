import { Link } from 'react-router';
import { useReviewQueue } from '../api/hooks';
import { EmptyState, ErrorMessage, Loading } from '../components/States';
import { TimeAgo } from '../components/TimeAgo';

export function ReviewQueuePage() {
  const queue = useReviewQueue();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Review queue</h1>
        <p className="mt-1 text-sm text-slate-500">Oldest submissions first.</p>
      </div>

      {queue.isPending && <Loading />}
      {queue.isError && <ErrorMessage error={queue.error} retry={() => void queue.refetch()} />}
      {queue.data?.length === 0 && <EmptyState>Nothing to review right now.</EmptyState>}
      {queue.data && queue.data.length > 0 && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {queue.data.map((item) => (
            <li key={item.submissionId}>
              <Link
                to={`/requirements/${item.requirement.id}`}
                className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50"
              >
                <span>
                  <span className="font-medium">
                    <span className="text-slate-500">{item.requirement.code}</span>{' '}
                    {item.requirement.title}
                  </span>
                  <span className="block text-sm text-slate-500">
                    {item.author.name} · {item.fileCount} {item.fileCount === 1 ? 'file' : 'files'}
                  </span>
                </span>
                <span className="text-sm text-slate-500">
                  <TimeAgo iso={item.submittedAt} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
