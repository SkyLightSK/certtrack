import type { ApiErrorBody } from '@certtrack/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(body.error);
    this.name = 'ApiError';
  }
}

/** fetch for our API: sends the session cookie, parses JSON, throws ApiError on 4xx/5xx. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isForm = init.body instanceof FormData;
  // An absolute URL, so the same code works in the browser and in tests (Node's fetch
  // needs one).
  const res = await fetch(new URL(`/api${path}`, window.location.origin), {
    ...init,
    credentials: 'same-origin',
    headers: {
      ...(init.body && !isForm && { 'Content-Type': 'application/json' }),
      ...init.headers,
    },
  });

  if (res.status === 204) return undefined as T;

  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const error = (body as ApiErrorBody | null) ?? { error: `Request failed (${res.status})` };
    throw new ApiError(res.status, error);
  }
  return body as T;
}

export const json = (value: unknown) => JSON.stringify(value);
