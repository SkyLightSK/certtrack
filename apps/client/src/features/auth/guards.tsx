import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import type { Role, User } from '@certtrack/shared';
import { useMe } from '../../api/hooks';
import { ErrorMessage, Loading } from '../../components/States';

/** Renders children for a logged-in user, or sends the visitor to /login. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const me = useMe();
  const location = useLocation();

  if (me.isPending) return <Loading />;
  if (me.isError) return <ErrorMessage error={me.error} retry={() => void me.refetch()} />;
  if (!me.data) {
    const next = location.pathname + location.search;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }
  return children;
}

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const me = useMe();
  if (!me.data || !roles.includes(me.data.role)) {
    return (
      <p role="alert" className="py-10 text-center text-sm text-slate-500">
        You don't have access to this page.
      </p>
    );
  }
  return children;
}

/** The logged-in user, for components rendered inside RequireAuth. */
export function useCurrentUser(): User {
  const { data } = useMe();
  if (!data) throw new Error('useCurrentUser must be used inside RequireAuth');
  return data;
}
