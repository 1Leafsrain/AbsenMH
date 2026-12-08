// Server side of the gate screen. The device token lives in an HttpOnly cookie that only the route handlers under
// /gerbang/api read, so no script in the page can copy it. They pass it on to the API as the X-Device-Token header,
// exactly as a card reader on the network would.
import type { NextRequest } from 'next/server';

/** Same default as the rewrite in next.config.ts. */
const API_URL = process.env.API_URL ?? 'http://127.0.0.1:3001';

export const GATE_COOKIE = 'gate_device';

const TOKEN_SHAPE = /^dv1\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[A-Za-z0-9_-]{20,200}$/;
export const isDeviceToken = (value: string) => TOKEN_SHAPE.test(value);

export const cookieOptions = {
  httpOnly: true,
  sameSite: 'strict' as const,
  // Like the session cookie: HTTPS only in production.
  secure: process.env.NODE_ENV === 'production',
  path: '/gerbang',
  // Browsers keep a cookie for at most 400 days.
  maxAge: 400 * 24 * 60 * 60,
};

/** Only the gate page itself may call these routes: another site must not connect this screen to its own device. */
export function fromThisSite(request: NextRequest) {
  const site = request.headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  const origin = request.headers.get('origin');
  try {
    return !!origin && new URL(origin).host === request.headers.get('host');
  } catch {
    return false;
  }
}

/** An error in the API's own envelope, so the page reads every answer the same way. */
export const failure = (status: number, code: string, message: string) => Response.json({ success: false, error: { code, message } }, { status });

export const refused = () => failure(403, 'FORBIDDEN', 'Permintaan ditolak.');
export const notConnected = () => failure(401, 'UNAUTHENTICATED', 'Layar ini belum dihubungkan ke perangkat.');

/** Calls a device route of the API with the token and hands its answer back unchanged. */
export async function callDevice(path: string, token: string, body?: unknown) {
  try {
    const response = await fetch(`${API_URL}/v1${path}`, {
      method: 'POST',
      headers: { 'X-Device-Token': token, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!payload) return failure(502, 'BAD_GATEWAY', 'Jawaban server absensi tidak terbaca.');
    return Response.json(payload, { status: response.status });
  } catch {
    return failure(503, 'SERVICE_UNAVAILABLE', 'Server absensi tidak dapat dihubungi.');
  }
}
