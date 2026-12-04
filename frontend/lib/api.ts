'use client';

import { useCallback, useEffect, useState } from 'react';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}) {
  const response = await fetch(`/api/v1${path}`, {
    method: options.method ?? 'GET',
    headers: options.body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    const details: unknown = payload?.error?.details;
    const extra = Array.isArray(details) ? ` ${details.join(' ')}` : '';
    throw new ApiError(response.status, `${payload?.error?.message ?? 'Server tidak dapat dihubungi.'}${extra}`);
  }
  return payload as { data: T; meta?: { nextCursor: string | null } };
}

export function useApi<T>(path: string | null) {
  const [state, setState] = useState<{ path: string; data?: T; nextCursor?: string | null; error?: string }>();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!path) return;
    let active = true;
    api<T>(path).then(
      (result) => active && setState({ path, data: result.data, nextCursor: result.meta?.nextCursor }),
      (error: Error) => active && setState({ path, error: error.message }),
    );
    return () => {
      active = false;
    };
  }, [path, version]);

  const current = state?.path === path ? state : undefined;
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { data: current?.data, nextCursor: current?.nextCursor, error: current?.error, loading: !current, reload };
}
