import type { NextRequest } from 'next/server';
import { callDevice, fromThisSite, GATE_COOKIE, notConnected, refused } from '../../device';

/** Tells the API this gate is still there, and brings back the device name and the school's clock. */
export async function POST(request: NextRequest) {
  if (!fromThisSite(request)) return refused();
  const token = request.cookies.get(GATE_COOKIE)?.value;
  if (!token) return notConnected();
  return callDevice('/devices/heartbeat', token);
}
