import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import type {
  ActivityEvent,
  CreateUserInput,
  LoginInput,
  Page,
  Progress,
  RequirementDetail,
  RequirementFilters,
  RequirementListItem,
  ReviewInput,
  ReviewQueueItem,
  Role,
  Session,
  UploadTarget,
  User,
} from '@certtrack/shared';
import { api, json, uploadFile } from './client';

export const keys = {
  me: ['me'] as const,
  progress: ['progress'] as const,
  requirements: (filters: RequirementFilters = {}) => ['requirements', filters] as const,
  requirement: (id: string) => ['requirement', id] as const,
  activity: ['activity'] as const,
  reviewQueue: ['review-queue'] as const,
  users: ['users'] as const,
};

// ---- session ----

// The public demo opens straight into the app: a visitor without a session is logged in
// as the demo member. Logging out turns that off until the tab is closed, so the login
// page and the other demo accounts can still be reached.
const LOGGED_OUT = 'certtrack.logged-out';

async function loadSessionUser(): Promise<User | null> {
  const { user, demo } = await api<Session>('/auth/session');
  if (user || !demo || sessionStorage.getItem(LOGGED_OUT)) return user;
  return api<User>('/auth/demo', { method: 'POST' });
}

export function useMe() {
  return useQuery({ queryKey: keys.me, queryFn: loadSessionUser, staleTime: Infinity });
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) =>
      api<User>('/auth/login', { method: 'POST', body: json(input) }),
    onSuccess: (user) => {
      sessionStorage.removeItem(LOGGED_OUT);
      queryClient.setQueryData(keys.me, user);
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () => api<void>('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      sessionStorage.setItem(LOGGED_OUT, 'yes');
      queryClient.setQueryData(keys.me, null);
      // The app's pages can't render without a user, so switch to the login page right
      // now. A normal navigation runs as a transition, which leaves them on screen for
      // any render that happens before it finishes.
      void navigate('/login', { flushSync: true });
      // Drop everything else cached for the previous user.
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== keys.me[0] });
    },
  });
}

// ---- requirements ----

export function useProgress() {
  return useQuery({ queryKey: keys.progress, queryFn: () => api<Progress>('/progress') });
}

export function useRequirements(filters: RequirementFilters) {
  const params = new URLSearchParams(
    Object.entries(filters).filter((entry): entry is [string, string] => Boolean(entry[1])),
  );
  return useQuery({
    queryKey: keys.requirements(filters),
    queryFn: () => api<RequirementListItem[]>(`/requirements?${params}`),
    // Keep the old list on screen while a new filter loads, instead of flashing a spinner.
    placeholderData: keepPreviousData,
  });
}

export function useRequirement(id: string) {
  return useQuery({
    queryKey: keys.requirement(id),
    queryFn: () => api<RequirementDetail>(`/requirements/${id}`),
  });
}

function useRefreshAfterChange() {
  const queryClient = useQueryClient();
  return (detail: RequirementDetail) => {
    queryClient.setQueryData(keys.requirement(detail.id), detail);
    for (const key of [['requirements'], keys.progress, keys.activity, keys.reviewQueue]) {
      void queryClient.invalidateQueries({ queryKey: key });
    }
  };
}

export function useSubmitEvidence(requirementId: string) {
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: async ({ note, files }: { note: string; files: File[] }) => {
      const targets = await api<UploadTarget[]>('/uploads', {
        method: 'POST',
        body: json({ files: files.map(({ name, type, size }) => ({ name, type, size })) }),
      });
      await Promise.all(targets.map((target, i) => uploadFile(target.url, files[i]!)));

      return api<RequirementDetail>(`/requirements/${requirementId}/submissions`, {
        method: 'POST',
        body: json({ note, files: targets.map((t, i) => ({ key: t.key, name: files[i]!.name })) }),
      });
    },
    onSuccess: refresh,
  });
}

export function useReview() {
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: ({ submissionId, review }: { submissionId: string; review: ReviewInput }) =>
      api<RequirementDetail>(`/submissions/${submissionId}/review`, {
        method: 'POST',
        body: json(review),
      }),
    onSuccess: refresh,
  });
}

export function useReviewQueue() {
  return useQuery({
    queryKey: keys.reviewQueue,
    queryFn: () => api<ReviewQueueItem[]>('/reviews/queue'),
  });
}

export function useActivity() {
  return useInfiniteQuery({
    queryKey: keys.activity,
    queryFn: ({ pageParam }) =>
      api<Page<ActivityEvent>>(`/activity?limit=10${pageParam ? `&cursor=${pageParam}` : ''}`),
    initialPageParam: '',
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

// ---- users ----

export function useUsers() {
  return useQuery({ queryKey: keys.users, queryFn: () => api<User[]>('/users') });
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateUserInput) =>
      api<User>('/users', { method: 'POST', body: json(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.users }),
  });
}

export function useUpdateRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: Role }) =>
      api<User>(`/users/${userId}/role`, { method: 'PATCH', body: json({ role }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.users }),
  });
}
