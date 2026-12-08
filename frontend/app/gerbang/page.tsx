import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { GATE_COOKIE } from './device';
import { GateScreen } from './gate-screen';

export const metadata: Metadata = { title: 'Layar Gerbang' };

/** The screen at the school gate. It has no login: the device token connected to it is its only credential. */
export default async function GatePage() {
  const connected = (await cookies()).has(GATE_COOKIE);
  return <GateScreen connected={connected} />;
}
