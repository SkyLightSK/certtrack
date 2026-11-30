import type { RequirementStatus } from '@certtrack/shared';
import { STATUS_LABEL } from '../lib/status';

const STYLES: Record<RequirementStatus, string> = {
  NOT_STARTED: 'bg-slate-100 text-slate-600 ring-slate-200',
  IN_REVIEW: 'bg-amber-50 text-amber-800 ring-amber-200',
  CHANGES_REQUESTED: 'bg-rose-50 text-rose-700 ring-rose-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
};

export function StatusBadge({ status }: { status: RequirementStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STYLES[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}
