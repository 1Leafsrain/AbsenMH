// Record-level scope shared by the school modules. Every filter starts from the session's school.
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { type AuthContext, tenant } from '../auth/context.js';
import type { Tx } from '../database/db.js';
import type { Prisma, Role } from '../generated/prisma/client.js';

export const ADMIN: Role[] = ['SCHOOL_ADMIN'];
export const STAFF: Role[] = ['SCHOOL_ADMIN', 'TEACHER'];
export const EVERYONE: Role[] = ['SCHOOL_ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN'];

export const roleOf = (auth: AuthContext) => auth.membership!.role;
export const wholeSchool = (auth: AuthContext) => ({ schoolId: tenant(auth).schoolId });

/** Teachers: classes they lead or teach. Students and guardians: the current class. */
export function classesOf(auth: AuthContext): Prisma.SchoolClassWhereInput {
  const { schoolId } = tenant(auth);
  const { userId } = auth;
  switch (roleOf(auth)) {
    case 'SCHOOL_ADMIN':
      return { schoolId };
    case 'TEACHER':
      return { schoolId, OR: [{ homeroomTeacher: { userId } }, { lessons: { some: { teacher: { userId } } } }] };
    case 'STUDENT':
      return { schoolId, students: { some: { endDate: null, student: { userId } } } };
    case 'GUARDIAN':
      return { schoolId, students: { some: { endDate: null, student: { guardians: { some: { guardian: { userId } } } } } } };
  }
}

/**
 * Subjects a member works with in the question bank: every subject for administrators, the subjects on a teacher's
 * timetable for teachers. Teaching assignments (planned) will replace the timetable here and in assertTeaches.
 */
export function subjectsOf(auth: AuthContext): Prisma.SubjectWhereInput {
  const { schoolId } = tenant(auth);
  return roleOf(auth) === 'SCHOOL_ADMIN' ? { schoolId } : { schoolId, lessons: { some: { teacher: { userId: auth.userId } } } };
}

/** Class material goes to its class; teaching modules are shared between teachers only. */
export function materialsVisibleTo(auth: AuthContext): Prisma.MaterialWhereInput {
  const school = wholeSchool(auth);
  switch (roleOf(auth)) {
    case 'SCHOOL_ADMIN':
      return school;
    case 'TEACHER':
      return { ...school, OR: [{ authorUserId: auth.userId }, { kind: 'MODULE' }] };
    default:
      return { ...school, kind: { in: ['MATERIAL', 'ASSIGNMENT'] }, schoolClass: classesOf(auth) };
  }
}

/** Announcements and agenda: administrators see everything, others what is addressed to all or to their role. */
export function audienceOf(auth: AuthContext) {
  const role = roleOf(auth);
  return role === 'SCHOOL_ADMIN' ? {} : { audience: { in: ['ALL' as const, role] } };
}

/** Teachers may only write about a class and subject that is on their own schedule. */
export async function assertTeaches(tx: Tx, auth: AuthContext, subjectId: string, classId?: string) {
  if (roleOf(auth) === 'SCHOOL_ADMIN') return;
  const slot = await tx.lesson.findFirst({
    where: { ...wholeSchool(auth), subjectId, classId, teacher: { userId: auth.userId } },
    select: { id: true },
  });
  if (!slot) throw new ForbiddenException('Mata pelajaran atau kelas ini tidak ada di jadwal mengajar Anda.');
}

export async function ownStudent(tx: Tx, auth: AuthContext) {
  const student = await tx.student.findFirst({
    where: { ...wholeSchool(auth), userId: auth.userId },
    select: { id: true, fullName: true, studentNumber: true, classes: { where: { endDate: null }, select: { classId: true } } },
  });
  if (!student) throw new NotFoundException('Profil siswa belum terhubung.');
  return { ...student, classId: student.classes[0]?.classId };
}
