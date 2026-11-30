import { NavLink, Outlet, useNavigate } from 'react-router';
import { useLogout } from '../api/hooks';
import { useCurrentUser } from '../features/auth/guards';
import { ROLE_LABEL } from '../lib/status';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-2 text-sm font-medium ${
    isActive ? 'bg-emerald-50 text-emerald-800' : 'text-slate-600 hover:text-slate-900'
  }`;

export function Layout() {
  const user = useCurrentUser();
  const logout = useLogout();
  const navigate = useNavigate();
  const canReview = user.role === 'REVIEWER' || user.role === 'ADMIN';

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
          <NavLink to="/" className="flex items-center gap-2 font-semibold text-emerald-800">
            <img src="/favicon.svg" alt="" className="h-6 w-6" />
            certtrack
          </NavLink>
          <nav className="flex gap-1" aria-label="Main">
            <NavLink to="/" end className={linkClass}>
              Dashboard
            </NavLink>
            <NavLink to="/requirements" className={linkClass}>
              Requirements
            </NavLink>
            {canReview && (
              <NavLink to="/review" className={linkClass}>
                Review queue
              </NavLink>
            )}
            {user.role === 'ADMIN' && (
              <NavLink to="/users" className={linkClass}>
                Users
              </NavLink>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="text-slate-600">
              {user.name} <span className="text-slate-400">· {ROLE_LABEL[user.role]}</span>
            </span>
            <button
              type="button"
              className="rounded-md px-3 py-1.5 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              disabled={logout.isPending}
              onClick={() => logout.mutate(undefined, { onSuccess: () => navigate('/login') })}
            >
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
