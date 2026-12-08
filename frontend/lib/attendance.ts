// Attendance wording, colours and the spreadsheet export.

export const STATUSES = ['PRESENT', 'LATE', 'SICK', 'EXCUSED', 'ABSENT'] as const;
export type AttendanceStatus = (typeof STATUSES)[number];
export type LeaveKind = 'SICK' | 'EXCUSED';
/** Who made a mark: a teacher by hand, a card at the gate, or the student checking in for a lesson. */
export type AttendanceSource = 'MANUAL' | 'RFID' | 'FACE' | 'SELF';
export const sourceText: Record<AttendanceSource, string> = { MANUAL: 'Diisi guru', RFID: 'Kartu di gerbang', FACE: 'Wajah di gerbang', SELF: 'Absen sendiri' };

export const statusText: Record<AttendanceStatus, string> = {
  PRESENT: 'Hadir',
  LATE: 'Terlambat',
  SICK: 'Sakit',
  EXCUSED: 'Izin',
  ABSENT: 'Alpa',
};
/** One letter, as on a paper register. */
export const statusCode: Record<AttendanceStatus, string> = { PRESENT: 'H', LATE: 'T', SICK: 'S', EXCUSED: 'I', ABSENT: 'A' };
const statusColor: Record<AttendanceStatus, string> = {
  PRESENT: '#16a34a',
  LATE: '#7c3aed',
  SICK: '#f59e0b',
  EXCUSED: '#1d6ff2',
  ABSENT: '#e11d48',
};

export type Counts = Record<AttendanceStatus, number>;
export interface Tally {
  counts: Counts;
  total: number;
  /** Percentage present or late; null while nothing is recorded. */
  rate: number | null;
}

export const donutParts = (counts: Counts) =>
  STATUSES.map((status) => ({ label: statusText[status], value: counts[status], color: statusColor[status] }));

export const percent = (rate: number | null) => (rate === null ? '-' : `${rate}%`);

export interface AttendanceClass {
  id: string;
  name: string;
  academicYear: string;
  active: boolean;
  /** Whether the daily roll call is the caller's. */
  daily: boolean;
  subjects: { id: string; name: string; canRecord: boolean }[];
}
export interface ClassChoices {
  today: string;
  classes: AttendanceClass[];
}
export interface Roll {
  date: string;
  className: string;
  subject: string | null;
  recorded: boolean;
  readOnlyReason: string | null;
  canContactGuardians: boolean;
  students: {
    studentId: string;
    fullName: string;
    studentNumber: string;
    status: AttendanceStatus | null;
    note: string | null;
    source: AttendanceSource | null;
    /** School-local HH:MM when the card was tapped or the student checked in. */
    arrivedTime: string | null;
    leave: { kind: LeaveKind; status: 'PENDING' | 'APPROVED' } | null;
  }[];
}
export interface Recap {
  className: string;
  academicYear: string;
  subject: string | null;
  from: string;
  to: string;
  recordedDays: number;
  students: (Tally & { studentId: string; fullName: string; studentNumber: string; marks: Record<string, AttendanceStatus> | null })[];
}
export interface AttendanceSummary {
  month: string;
  students: (Tally & { id: string; fullName: string })[];
  classes: (Tally & { id: string; name: string; takenToday: boolean })[];
  overall: Tally | null;
}
export interface History {
  student: { id: string; fullName: string; studentNumber: string };
  daily: Tally;
  marks: { id: string; date: string; status: AttendanceStatus; note: string | null; subject: string | null }[];
}

/** First and last calendar day of a YYYY-MM month. */
export function monthRange(month: string) {
  const [year, number] = month.split('-').map(Number);
  return { from: `${month}-01`, to: new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10) };
}

/** A cell that starts like a formula is quoted as text, so a spreadsheet never runs it. */
const cell = (value: string | number) => {
  const text = String(value);
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
};

/** Semicolons and a byte-order mark open correctly in a spreadsheet set to Indonesian. */
export function downloadCsv(name: string, rows: (string | number)[][]) {
  const body = rows.map((row) => row.map(cell).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`﻿${body}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name.replace(/[^\w.-]+/g, '-');
  link.click();
  URL.revokeObjectURL(url);
}
