// Attendance wording, colours and the spreadsheet export.
import { workbook } from '@/lib/xlsx';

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

/**
 * The recap as an Excel workbook: one row per student with the counts as numbers, and the class and period on a second
 * sheet. Names are written as text cells, never as formulas, so a name such as "=1+1" is not run.
 */
export function recapWorkbook(recap: Recap, schoolName = '') {
  return workbook([
    {
      name: 'Rekap',
      header: true,
      textColumns: [0, 1],
      widths: [16, 36, 10, 10, 10, 10, 10, 16, 16],
      rows: [
        ['NIS', 'Nama', ...STATUSES.map((status) => statusText[status]), 'Jumlah catatan', 'Persentase hadir (%)'],
        ...recap.students.map((student) => [student.studentNumber, student.fullName, ...STATUSES.map((status) => student.counts[status]), student.total, student.rate]),
      ],
    },
    {
      name: 'Keterangan',
      textColumns: [1],
      widths: [20, 60],
      rows: [
        ['Sekolah', schoolName],
        ['Kelas', `${recap.className} (${recap.academicYear})`],
        ['Absensi', recap.subject ?? 'Harian'],
        ['Periode', `${recap.from} s.d. ${recap.to}`],
        ['Hari tercatat', recap.recordedDays],
        ['Persentase hadir', 'Hadir dan terlambat dibagi jumlah catatan; kosong bila belum ada catatan.'],
      ],
    },
  ]);
}

/** A file name without spaces or characters some systems reject, such as rekap-absen-X-IPA-1-2026-07-13-2026-12-08.xlsx. */
export const recapFileName = (recap: Recap) => `rekap-absen-${recap.className}-${recap.from}-${recap.to}`.replace(/[^\w.-]+/g, '-') + '.xlsx';
