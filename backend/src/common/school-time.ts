import type { Tx } from '../database/db.js';

/** Date and time at the school. `today` is midnight UTC, which is how date columns are compared. */
export async function schoolNow(tx: Tx, schoolId: string) {
  const { timezone } = await tx.school.findUniqueOrThrow({ where: { id: schoolId }, select: { timezone: true } });
  const now = new Date();
  const today = new Date(localDay(now, timezone));
  return { today, time: localTime(now, timezone), timezone };
}

export const day = (value: Date) => value.toISOString().slice(0, 10);

/** The calendar date a moment falls on at the school. */
export const localDay = (moment: Date, timezone: string) => new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(moment);

/** The school's clock (HH:MM) at a moment. */
export const localTime = (moment: Date, timezone: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(moment);

/** Minutes since midnight for an HH:MM value. */
export function minutesOf(clock: string) {
  const [hours, minutes] = clock.split(':').map(Number);
  return hours * 60 + minutes;
}

/** The moment a school-local date (YYYY-MM-DD) and clock time (HH:MM) stand for. */
export function instantAt(date: string, clock: string, timezone: string): Date {
  const guess = new Date(`${date}T${clock}:00Z`);
  const shown = new Date(`${localDay(guess, timezone)}T${localTime(guess, timezone)}:00Z`);
  return new Date(guess.getTime() - (shown.getTime() - guess.getTime()));
}

/** Monday to Friday: the school days of a school that has not chosen its own. */
export const DEFAULT_SCHOOL_DAYS = [1, 2, 3, 4, 5];

/** 1 = Monday ... 7 = Sunday, as lessons and school days store it. Takes a calendar date (midnight UTC). */
export const isoWeekday = (date: Date) => date.getUTCDay() || 7;

/** Whether the school holds lessons on this calendar date's day of the week. */
export const isSchoolDay = (schoolDays: number[] | null | undefined, date: Date) => (schoolDays ?? DEFAULT_SCHOOL_DAYS).includes(isoWeekday(date));
