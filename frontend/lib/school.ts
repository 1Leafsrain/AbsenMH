// Shared formatting and choices for the school modules.
import { type Role, roleLabel } from './types';

export const EVERYONE = Object.keys(roleLabel) as Role[];
export const STAFF: Role[] = ['SCHOOL_ADMIN', 'TEACHER'];
export const ADMIN: Role[] = ['SCHOOL_ADMIN'];

export const weekdays = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
/** 1 = Monday ... 7 = Sunday, for a YYYY-MM-DD calendar date. */
export const weekdayOf = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay() || 7;

export const rupiah = (value: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);

export const clock = (start: string, end: string) => `${start.replace(':', '.')} – ${end.replace(':', '.')}`;

export interface Choice {
  id: string;
  name: string;
}
export interface Options {
  subjects: Choice[];
  classes: Choice[];
  teachers: Choice[];
  students: Choice[];
}
export interface Lesson {
  id: string;
  weekday: number;
  startTime: string;
  endTime: string;
  room: string | null;
  subject: { name: string };
  schoolClass: { name: string };
  teacher: { fullName: string };
}
export interface Achievement {
  id: string;
  title: string;
  holder: string;
  date: string;
}
export interface Notice {
  id: string;
  title: string;
  detail: string;
  date: string;
  href: string;
  read: boolean;
}

/** WhatsApp click-to-chat. Nothing is sent by the app: the user reads and sends the message in WhatsApp. */
export function whatsappLink(phone: string, message: string) {
  const digits = phone.replace(/\D/g, '').replace(/^0/, '62');
  return digits.length >= 9 ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}` : null;
}
