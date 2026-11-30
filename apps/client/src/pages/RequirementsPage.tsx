import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { RequirementStatusSchema, type RequirementFilters } from '@certtrack/shared';
import { useProgress, useRequirements } from '../api/hooks';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState, ErrorMessage, Loading } from '../components/States';
import { TimeAgo } from '../components/TimeAgo';
import { STATUS_LABEL, STATUS_ORDER } from '../lib/status';

/** Filters live in the URL, so a filtered list can be shared or bookmarked. */
function useFilters() {
  const [params, setParams] = useSearchParams();
  const status = RequirementStatusSchema.safeParse(params.get('status'));

  const filters: RequirementFilters = {
    status: status.success ? status.data : undefined,
    section: params.get('section') || undefined,
    q: params.get('q') || undefined,
  };

  const update = (changes: Partial<Record<keyof RequirementFilters, string>>) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );
  };

  return [filters, update] as const;
}

export function RequirementsPage() {
  const [filters, setFilters] = useFilters();
  const requirements = useRequirements(filters);
  const sections = useProgress().data?.sections ?? [];

  // Typing updates the URL after a short pause instead of on every key.
  const [search, setSearch] = useState(filters.q ?? '');
  useEffect(() => {
    const timer = setTimeout(() => setFilters({ q: search.trim() }), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the text should trigger this
  }, [search]);

  const hasFilters = Boolean(filters.status || filters.section || filters.q);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Requirements</h1>

      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by code or title"
          aria-label="Search"
          className="w-64 rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          aria-label="Status"
          value={filters.status ?? ''}
          onChange={(e) => setFilters({ status: e.target.value })}
          className="rounded-md border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          {STATUS_ORDER.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABEL[status]}
            </option>
          ))}
        </select>
        <select
          aria-label="Section"
          value={filters.section ?? ''}
          onChange={(e) => setFilters({ section: e.target.value })}
          className="rounded-md border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All sections</option>
          {sections.map((section) => (
            <option key={section.id} value={section.code}>
              {section.title}
            </option>
          ))}
        </select>
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setFilters({ status: '', section: '', q: '' });
            }}
            className="text-sm text-slate-600 hover:text-slate-900"
          >
            Clear filters
          </button>
        )}
      </div>

      {requirements.isPending && <Loading />}
      {requirements.isError && (
        <ErrorMessage error={requirements.error} retry={() => void requirements.refetch()} />
      )}
      {requirements.data?.length === 0 && (
        <EmptyState>
          {hasFilters ? 'No requirements match these filters.' : 'There are no requirements yet.'}
        </EmptyState>
      )}
      {requirements.data && requirements.data.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Requirement</th>
                <th className="px-4 py-3 font-medium">Section</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Last change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requirements.data.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link
                      to={`/requirements/${r.id}`}
                      className="font-medium hover:text-emerald-800"
                    >
                      <span className="text-slate-500">{r.code}</span> {r.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{r.section.title}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {r.updatedAt ? <TimeAgo iso={r.updatedAt} /> : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
