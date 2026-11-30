import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { LoginSchema, type LoginInput } from '@certtrack/shared';
import { ApiError } from '../api/client';
import { useLogin, useMe } from '../api/hooks';

const DEMO_ACCOUNTS = [
  ['member@certtrack.dev', 'Member'],
  ['reviewer@certtrack.dev', 'Reviewer'],
  ['admin@certtrack.dev', 'Admin'],
] as const;

/** Only follow redirects inside the app, never to another site. */
function safeNext(next: string | null) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

export function LoginPage() {
  const me = useMe();
  const login = useLogin();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginInput>({ resolver: zodResolver(LoginSchema) });

  if (me.data) return <Navigate to={next} replace />;

  const onSubmit = handleSubmit((input) =>
    login.mutate(input, { onSuccess: () => navigate(next, { replace: true }) }),
  );

  const loginError =
    login.error instanceof ApiError ? login.error.message : login.error && 'Could not log in';

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2 text-xl font-semibold text-emerald-800">
          <img src="/favicon.svg" alt="" className="h-8 w-8" />
          certtrack
        </div>
        <form
          onSubmit={onSubmit}
          noValidate
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h1 className="text-lg font-semibold">Log in</h1>

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              aria-invalid={Boolean(errors.email)}
              {...register('email')}
            />
            {errors.email && <p className="mt-1 text-sm text-rose-700">{errors.email.message}</p>}
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              aria-invalid={Boolean(errors.password)}
              {...register('password')}
            />
            {errors.password && (
              <p className="mt-1 text-sm text-rose-700">{errors.password.message}</p>
            )}
          </div>

          {loginError && (
            <p role="alert" className="text-sm text-rose-700">
              {loginError}
            </p>
          )}

          <button
            type="submit"
            disabled={login.isPending}
            className="w-full rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {login.isPending ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <div className="mt-4 rounded-lg bg-slate-100 p-4 text-sm text-slate-600">
          <p className="font-medium text-slate-700">Demo accounts</p>
          <p className="mt-1">
            Password for all of them: <code>certtrack-demo</code>
          </p>
          <ul className="mt-2 space-y-1">
            {DEMO_ACCOUNTS.map(([email, role]) => (
              <li key={email}>
                <button
                  type="button"
                  className="text-emerald-800 underline-offset-2 hover:underline"
                  onClick={() => {
                    setValue('email', email);
                    setValue('password', 'certtrack-demo');
                  }}
                >
                  {email}
                </button>{' '}
                <span className="text-slate-400">({role})</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
