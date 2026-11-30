import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { CreateUserSchema, RoleSchema, type CreateUserInput, type Role } from '@certtrack/shared';
import { useCreateUser, useUpdateRole, useUsers } from '../api/hooks';
import { Card, ErrorMessage, Loading } from '../components/States';
import { useCurrentUser } from '../features/auth/guards';
import { ROLE_LABEL } from '../lib/status';

const ROLES = RoleSchema.options;

export function UsersPage() {
  const me = useCurrentUser();
  const users = useUsers();
  const updateRole = useUpdateRole();

  return (
    <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Users</h1>
        {users.isPending && <Loading />}
        {users.isError && <ErrorMessage error={users.error} />}
        {updateRole.isError && <ErrorMessage error={updateRole.error} />}
        {users.data && (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {users.data.map((user) => (
              <li key={user.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <span>
                  <span className="font-medium">{user.name}</span>
                  <span className="block text-sm text-slate-500">{user.email}</span>
                </span>
                {user.id === me.id ? (
                  <span className="text-sm text-slate-500">{ROLE_LABEL[user.role]} (you)</span>
                ) : (
                  <select
                    aria-label={`Role of ${user.name}`}
                    value={user.role}
                    disabled={updateRole.isPending}
                    onChange={(e) =>
                      updateRole.mutate({ userId: user.id, role: e.target.value as Role })
                    }
                    className="rounded-md border border-slate-300 px-2 py-1 text-sm"
                  >
                    {ROLES.map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABEL[role]}
                      </option>
                    ))}
                  </select>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <NewUserForm />
    </div>
  );
}

function NewUserForm() {
  const createUser = useCreateUser();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateUserInput>({
    resolver: zodResolver(CreateUserSchema),
    defaultValues: { role: 'MEMBER' },
  });

  const onSubmit = handleSubmit((input) =>
    createUser.mutate(input, { onSuccess: () => reset({ role: 'MEMBER' }) }),
  );

  const field = 'mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm';

  return (
    <Card>
      <h2 className="mb-4 font-medium">Add a user</h2>
      <form onSubmit={onSubmit} noValidate className="space-y-3">
        <div>
          <label htmlFor="name" className="text-sm font-medium text-slate-700">
            Name
          </label>
          <input id="name" className={field} {...register('name')} />
          {errors.name && <p className="mt-1 text-sm text-rose-700">{errors.name.message}</p>}
        </div>
        <div>
          <label htmlFor="new-email" className="text-sm font-medium text-slate-700">
            Email
          </label>
          <input id="new-email" type="email" className={field} {...register('email')} />
          {errors.email && <p className="mt-1 text-sm text-rose-700">{errors.email.message}</p>}
        </div>
        <div>
          <label htmlFor="role" className="text-sm font-medium text-slate-700">
            Role
          </label>
          <select id="role" className={field} {...register('role')}>
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABEL[role]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="new-password" className="text-sm font-medium text-slate-700">
            Temporary password
          </label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            className={field}
            {...register('password')}
          />
          {errors.password && (
            <p className="mt-1 text-sm text-rose-700">{errors.password.message}</p>
          )}
        </div>
        {createUser.isError && <ErrorMessage error={createUser.error} />}
        {createUser.isSuccess && (
          <p role="status" className="text-sm text-emerald-700">
            {createUser.data.name} can log in now.
          </p>
        )}
        <button
          type="submit"
          disabled={createUser.isPending}
          className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
        >
          Add user
        </button>
      </form>
    </Card>
  );
}
