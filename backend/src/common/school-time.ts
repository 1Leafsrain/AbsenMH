import type { Tx } from '../database/db.js';

/** Date and time at the school. `today` is midnight UTC, which is how date columns are compared. */
export async function schoolNow(tx: Tx, schoolId: string) {
  const { timezone } = await tx.school.findUniqueOrThrow({ where: { id: schoolId }, select: { timezone: true } });
  const now = new Date();
  const today = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(now));
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  return { today, time, timezone };
}

export const day = (value: Date) => value.toISOString().slice(0, 10);

/** The calendar date a moment falls on at the school. */
export const localDay = (moment: Date, timezone: string) => new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(moment);
