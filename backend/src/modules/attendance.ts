// Shared rules for attendance: who may see or tick a class, who was in it, and how marks are counted.
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuthContext } from '../auth/context.js';
import type { Tx } from '../database/db.js';
import type { AttendanceStatus, Prisma } from '../generated/prisma/client.js';
import { classesOf, roleOf, wholeSchool } from './scopes.js';

/** Teachers may tick or correct this many days back; older dates are for an administrator. */
export const TEACHER_BACK_DAYS = 7;

export const STATUSES = ['PRESENT', 'LATE', 'SICK', 'EXCUSED', 'ABSENT'] as const satisfies readonly AttendanceStatus[];
export type Counts = Record<AttendanceStatus, number>;

export const noCounts = (): Counts => ({ PRESENT: 0, LATE: 0, SICK: 0, EXCUSED: 0, ABSENT: 0 });

/** Attendance rate: arriving late still counts as attending. Null while nothing is recorded. */
export function summarize(counts: Counts) {
  const total = STATUSES.reduce((sum, status) => sum + counts[status], 0);
  return { counts, total, rate: total ? Math.round(((counts.PRESENT + counts.LATE) / total) * 100) : null };
}

export function count(rows: { status: AttendanceStatus }[]) {
  const counts = noCounts();
  for (const row of rows) counts[row.status] += 1;
  return summarize(counts);
}

/**
 * The day's roll call belongs to the homeroom teacher, a subject's roll call to the teacher who has it
 * on the timetable. The homeroom teacher may read both. Administrators may do either.
 */
export async function classAccess(tx: Tx, auth: AuthContext, classId: string, subjectId?: string) {
  const school = wholeSchool(auth);
  const found = await tx.schoolClass.findFirst({
    where: { AND: [classesOf(auth), { id: classId }] },
    select: {
      id: true,
      name: true,
      academicYear: { select: { name: true, startDate: true, endDate: true } },
      homeroomTeacher: { select: { userId: true } },
    },
  });
  if (!found) throw new NotFoundException('Kelas tidak ditemukan.');
  let subject: { id: string; name: string } | null = null;
  if (subjectId) {
    subject = await tx.subject.findFirst({ where: { ...school, id: subjectId }, select: { id: true, name: true } });
    if (!subject) throw new NotFoundException('Mata pelajaran tidak ditemukan.');
  }
  const admin = roleOf(auth) === 'SCHOOL_ADMIN';
  const homeroom = found.homeroomTeacher?.userId === auth.userId;
  const teaches =
    !!subjectId && !!(await tx.lesson.findFirst({ where: { ...school, classId, subjectId, teacher: { userId: auth.userId } }, select: { id: true } }));
  const canRecord = admin || (subjectId ? teaches : homeroom);
  if (!canRecord && !homeroom) {
    throw new ForbiddenException(
      subjectId ? 'Absensi mata pelajaran ini hanya untuk pengajarnya dan wali kelas.' : 'Absensi harian hanya untuk wali kelas.',
    );
  }
  return { schoolClass: found, subject, canRecord, canContactGuardians: admin || homeroom };
}

/** Why the caller cannot write a roll call for this date, or null when they can. */
export function dateProblem(auth: AuthContext, date: Date, today: Date, year: { startDate: Date; endDate: Date }) {
  if (date > today) return 'Absensi tidak dapat diisi untuk tanggal yang belum tiba.';
  if (date < year.startDate || date > year.endDate) return 'Tanggal ini di luar tahun ajaran kelas tersebut.';
  if (roleOf(auth) !== 'SCHOOL_ADMIN' && today.getTime() - date.getTime() > TEACHER_BACK_DAYS * 86_400_000) {
    return `Guru hanya dapat mengisi atau mengubah ${TEACHER_BACK_DAYS} hari ke belakang. Hubungi admin sekolah.`;
  }
  return null;
}

const person = { id: true, fullName: true, studentNumber: true } satisfies Prisma.StudentSelect;

/** Students who belonged to the class at some point in the period, plus anyone with a mark from it. */
export async function roster(tx: Tx, schoolId: string, classId: string, from: Date, to: Date, marked: string[] = []) {
  return tx.student.findMany({
    where: {
      schoolId,
      OR: [
        { classes: { some: { classId, startDate: { lte: to }, OR: [{ endDate: null }, { endDate: { gt: from } }] } } },
        { id: { in: marked } },
      ],
    },
    select: person,
    orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
  });
}
