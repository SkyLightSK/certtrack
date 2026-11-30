import { useState } from 'react';
import { ReviewSchema, type ReviewInput } from '@certtrack/shared';
import { useReview } from '../../api/hooks';
import { ErrorMessage } from '../../components/States';

export function ReviewForm({ submissionId }: { submissionId: string }) {
  const review = useReview();
  const [comment, setComment] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);

  const decide = (decision: ReviewInput['decision']) => {
    // Same schema as the API: requesting changes needs a comment, approving doesn't.
    const parsed = ReviewSchema.safeParse({ decision, comment });
    if (!parsed.success) {
      setCommentError(parsed.error.issues[0]?.message ?? 'Invalid review');
      return;
    }
    setCommentError(null);
    review.mutate({ submissionId, review: parsed.data });
  };

  return (
    <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
      <h3 className="text-sm font-medium text-amber-900">Your review</h3>
      <div>
        <label htmlFor="comment" className="block text-sm text-slate-700">
          Comment <span className="text-slate-500">(required when asking for changes)</span>
        </label>
        <textarea
          id="comment"
          rows={2}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          aria-invalid={Boolean(commentError)}
        />
        {commentError && <p className="mt-1 text-sm text-rose-700">{commentError}</p>}
      </div>
      {review.isError && <ErrorMessage error={review.error} />}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={review.isPending}
          onClick={() => decide('APPROVE')}
          className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
        >
          Approve
        </button>
        <button
          type="button"
          disabled={review.isPending}
          onClick={() => decide('REQUEST_CHANGES')}
          className="rounded-md bg-white px-4 py-2 text-sm font-medium text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50 disabled:opacity-60"
        >
          Request changes
        </button>
      </div>
    </div>
  );
}
