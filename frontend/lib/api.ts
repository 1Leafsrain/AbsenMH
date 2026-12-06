'use client';

import { useCallback, useEffect, useState } from 'react';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** One line per problem, when the server lists them. */
    readonly details: string[] = [],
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
  return read<T>(response);
}

async function read<T>(response: Response) {
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    const raw: unknown = payload?.error?.details;
    const details = Array.isArray(raw) ? raw.map(String) : [];
    const message = [payload?.error?.message ?? 'Server tidak dapat dihubungi.', ...details].join(' ');
    throw new ApiError(response.status, message, details);
  }
  return payload as { data: T; meta?: { nextCursor: string | null } };
}

export interface FileInfo {
  id: string;
  name: string;
  mime: string;
  size: number;
}
export type FilePurpose = 'STUDENT_PHOTO' | 'ATTACHMENT' | 'SUBMISSION' | 'PAYMENT_PROOF' | 'LEAVE_NOTE';

export const MAX_UPLOAD = 5 * 1024 * 1024;
export const fileUrl = (id: string) => `/api/v1/files/${id}`;

/** Sends the bytes as they are; the server decides the type from the content and the name. */
export async function uploadFile(file: File, purpose: FilePurpose) {
  if (file.size > MAX_UPLOAD) throw new ApiError(413, 'Ukuran berkas maksimal 5 MB.');
  const query = new URLSearchParams({ purpose, name: file.name.slice(-150) });
  const response = await fetch(`/api/v1/files?${query}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: file,
  });
  return (await read<FileInfo>(response)).data;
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
