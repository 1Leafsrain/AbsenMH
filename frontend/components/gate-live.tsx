'use client';

import { useEffect, useState } from 'react';
import type { AttendanceTimes } from '@/components/devices';
import { api } from '@/lib/api';

export interface GateTap {
  id: string;
  identifier: string;
  direction: 'IN' | 'OUT';
  occurredAt: string;
  /** School-local HH:MM. */
  time: string;
  result: 'ACCEPTED' | 'DUPLICATE' | 'UNKNOWN_CREDENTIAL' | 'BLOCKED_CREDENTIAL' | 'NO_CONSENT';
  effect: string | null;
  simulated: boolean;
  device: { name: string; location: string | null };
  holder: string | null;
  holderType: 'STUDENT' | 'TEACHER' | null;
  className: string | null;
}

export interface GateDevice {
  id: string;
  name: string;
  kind: 'RFID_READER' | 'FACE_TERMINAL';
  location: string | null;
  simulated: boolean;
  lastSeenAt: string | null;
  online: boolean;
}

export interface GateLive {
  /** School-local YYYY-MM-DD and HH:MM when the server answered. */
  date: string;
  time: string;
  /** Whether today is one of the school's days; on other days the gate records no arrival. */
  schoolDay?: boolean;
  settings: AttendanceTimes & { schoolDays?: number[] };
  counts: Record<'students' | 'present' | 'late' | 'sick' | 'excused' | 'absent' | 'notYet' | 'departed' | 'leftEarly', number>;
  recent: GateTap[];
  devices: GateDevice[];
}

/**
 * Today's gate activity, asked again every `every` milliseconds while the tab is visible. A refresh that fails keeps
 * the last answer on screen, with the error beside it.
 */
export function useGateLive(enabled: boolean, every: number) {
  const [live, setLive] = useState<GateLive>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let asking = false;
    const load = async () => {
      if (asking || document.visibilityState === 'hidden') return;
      asking = true;
      try {
        const { data } = await api<GateLive>('/gate/live');
        if (active) {
          setLive(data);
          setError('');
        }
      } catch (failure) {
        if (active) setError((failure as Error).message);
      } finally {
        asking = false;
      }
    };
    void load();
    const timer = setInterval(load, every);
    document.addEventListener('visibilitychange', load);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [enabled, every]);

  return { live, error, loading: enabled && !live && !error };
}

export const dotted = (clock: string) => clock.replace(':', '.');

export const longDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
