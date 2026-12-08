import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { callDevice, cookieOptions, failure, fromThisSite, GATE_COOKIE, isDeviceToken, refused } from '../../device';

/** Connects this screen to a device. The token is tried on the API first and kept only when the API knows it. */
export async function POST(request: NextRequest) {
  if (!fromThisSite(request)) return refused();
  const body = await request.json().catch(() => null);
  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  if (!isDeviceToken(token)) {
    return failure(400, 'BAD_REQUEST', 'Token tidak dikenali. Salin ulang token perangkat dari halaman Kartu & Perangkat Absensi.');
  }
  const answer = await callDevice('/devices/heartbeat', token);
  if (answer.ok) (await cookies()).set(GATE_COOKIE, token, cookieOptions);
  return answer;
}

/** Disconnects this screen. The device stays usable elsewhere until an administrator deactivates it. */
export async function DELETE(request: NextRequest) {
  if (!fromThisSite(request)) return refused();
  (await cookies()).set(GATE_COOKIE, '', { ...cookieOptions, maxAge: 0 });
  return Response.json({ success: true, data: { connected: false } });
}
