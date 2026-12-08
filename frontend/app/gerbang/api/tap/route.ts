import type { NextRequest } from 'next/server';
import { callDevice, failure, fromThisSite, GATE_COOKIE, notConnected, refused } from '../../device';

/** Passes taps on to the API's reader route. The API checks every field; this only refuses what is not a batch. */
export async function POST(request: NextRequest) {
  if (!fromThisSite(request)) return refused();
  const token = request.cookies.get(GATE_COOKIE)?.value;
  if (!token) return notConnected();
  const body = await request.json().catch(() => null);
  if (!Array.isArray(body?.events)) return failure(400, 'BAD_REQUEST', 'Data ketukan tidak lengkap.');
  return callDevice('/devices/events', token, { events: body.events });
}
