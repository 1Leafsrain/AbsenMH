import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { createAccount } from '../auth/accounts.js';
import { actor, type AuthContext, tenant } from '../auth/context.js';
import { Page } from '../common/http.js';
import { schoolNow } from '../common/school-time.js';
import { Db } from '../database/db.js';
import type { Prisma } from '../generated/prisma/client.js';
import { claimFile, releaseFiles } from '../files/files.js';
import { issueStudentCards } from '../modules/cards.js';
import type { CreateGuardian, CreateStudent, ImportStudents, ListStudents, UpdateStudent } from './students.schemas.js';

const activeClass = {
  where: { endDate: null },
  select: { schoolClass: { select: { id: true, name: true, major: { select: { name: true } } } } },
} satisfies Prisma.Student$classesArgs;

const summary = {
  id: true,
  studentNumber: true,
  fullName: true,
  status: true,
  birthDate: true,
  photoFileId: true,
  classes: activeClass,
} satisfies Prisma.StudentSelect;

type Summary = Prisma.StudentGetPayload<{ select: typeof summary }>;

/** Response allowlist: never return database rows directly. */
export function toStudent({ classes, birthDate, ...student }: Summary) {
  return {
    ...student,
    birthDate: birthDate?.toISOString().slice(0, 10) ?? null,
    currentClass: classes[0]?.schoolClass ?? null,
  };
}

export const studentSummary = summary;

/** Record-level scope: which students the signed-in role may see. */
export function studentsVisibleTo(auth: AuthContext): Prisma.StudentWhereInput {
  const { schoolId } = tenant(auth);
  switch (auth.membership?.role) {
    case 'SCHOOL_ADMIN':
      return { schoolId };
    case 'TEACHER':
      return { schoolId, classes: { some: { endDate: null, schoolClass: { homeroomTeacher: { userId: auth.userId } } } } };
    case 'STUDENT':
      return { schoolId, userId: auth.userId };
    case 'GUARDIAN':
      return { schoolId, guardians: { some: { guardian: { userId: auth.userId } } } };
    default:
      return { schoolId, id: { in: [] } };
  }
}

@Injectable()
export class StudentsService {
  constructor(private readonly db: Db) {}

  list(auth: AuthContext, query: ListStudents) {
    const where: Prisma.StudentWhereInput = {
      AND: [
        studentsVisibleTo(auth),
        query.status ? { status: query.status } : {},
        query.q
          ? {
              OR: [
                { fullName: { contains: query.q, mode: 'insensitive' } },
                { studentNumber: { contains: query.q, mode: 'insensitive' } },
              ],
            }
          : {},
      ],
    };
    return this.db.run(tenant(auth), async (tx) => {
      const rows = await tx.student.findMany({
        where,
        select: summary,
        orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
        take: query.limit + 1,
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      });
      const items = rows.slice(0, query.limit);
      return new Page(items.map(toStudent), rows.length > query.limit ? items[items.length - 1].id : null);
    });
  }

  get(auth: AuthContext, studentId: string) {
    return this.db.run(tenant(auth), async (tx) => {
      const student = await tx.student.findFirst({ where: { AND: [studentsVisibleTo(auth), { id: studentId }] }, select: summary });
      if (!student) throw new NotFoundException('Siswa tidak ditemukan.');
      return toStudent(student);
    });
  }

  create(auth: AuthContext, input: CreateStudent) {
    const scope = tenant(auth);
    const { account, birthDate, ...data } = input;
    return this.db.run(scope, async (tx) => {
      const userId = account
        ? await createAccount(tx, scope.schoolId, 'STUDENT', { ...account, fullName: data.fullName })
        : undefined;
      const student = await tx.student.create({
        data: { ...data, schoolId: scope.schoolId, userId, birthDate: birthDate ? new Date(birthDate) : undefined },
        select: summary,
      });
      await audit(tx, { ...actor(auth), action: 'student.create', targetType: 'student', targetId: student.id });
      // Every new student gets a card number at once; the school prints or writes it onto the card.
      const cards = await issueStudentCards(tx, { schoolId: scope.schoolId, studentIds: [student.id], userId: auth.userId });
      await audit(tx, { ...actor(auth), action: 'credential.issue', targetType: 'student', targetId: student.id });
      return { ...toStudent(student), cardNumber: cards.get(student.id) ?? null };
    });
  }

  update(auth: AuthContext, studentId: string, input: UpdateStudent) {
    const scope = tenant(auth);
    const { birthDate, ...data } = input;
    return this.db.run(scope, async (tx) => {
      const student = await tx.student.update({
        where: { schoolId_id: { schoolId: scope.schoolId, id: studentId } },
        data: { ...data, birthDate: birthDate ? new Date(birthDate) : undefined },
        select: summary,
      });
      await audit(tx, { ...actor(auth), action: 'student.update', targetType: 'student', targetId: studentId });
      return toStudent(student);
    });
  }

  setPhoto(auth: AuthContext, studentId: string, fileId: string | null) {
    const scope = tenant(auth);
    const where = { schoolId_id: { schoolId: scope.schoolId, id: studentId } };
    return this.db.run(scope, async (tx) => {
      const before = await tx.student.findUnique({ where, select: { photoFileId: true } });
      if (!before) throw new NotFoundException('Siswa tidak ditemukan.');
      await claimFile(tx, auth, fileId, 'STUDENT_PHOTO', { current: before.photoFileId });
      const student = await tx.student.update({ where, data: { photoFileId: fileId }, select: summary });
      if (before.photoFileId !== fileId) await releaseFiles(tx, auth, [before.photoFileId]);
      await audit(tx, { ...actor(auth), action: 'student.photo', targetType: 'student', targetId: studentId });
      return toStudent(student);
    });
  }

  /** All rows or none: a half-imported file is harder to repair than a rejected one. */
  import(auth: AuthContext, { rows }: ImportStudents) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      const classes = await tx.schoolClass.findMany({
        where: { schoolId, academicYear: { isActive: true } },
        select: { id: true, name: true },
      });
      const classByName = new Map(classes.map((row) => [row.name.toLowerCase(), row.id]));
      const taken = new Set(
        (
          await tx.student.findMany({
            where: { schoolId, studentNumber: { in: rows.map((row) => row.studentNumber) } },
            select: { studentNumber: true },
          })
        ).map((row) => row.studentNumber),
      );
      const problems: string[] = [];
      const seen = new Set<string>();
      const ready = rows.map((row, index) => {
        const fail = (reason: string) => problems.push(`Baris ${index + 1}: ${reason}`);
        if (!row.studentNumber || row.studentNumber.length > 30) fail('NIS wajib diisi, maksimal 30 karakter.');
        else if (seen.has(row.studentNumber)) fail(`NIS ${row.studentNumber} muncul dua kali.`);
        else if (taken.has(row.studentNumber)) fail(`NIS ${row.studentNumber} sudah terdaftar.`);
        seen.add(row.studentNumber);
        if (!row.fullName || row.fullName.length > 150) fail('Nama wajib diisi, maksimal 150 karakter.');
        if (row.birthDate && !z.iso.date().safeParse(row.birthDate).success) fail('Tanggal lahir harus berformat TTTT-BB-HH.');
        const classId = row.className ? classByName.get(row.className.toLowerCase()) : undefined;
        if (row.className && !classId) fail(`Kelas "${row.className}" tidak ada pada tahun ajaran aktif.`);
        return { ...row, classId };
      });
      if (problems.length) throw new BadRequestException({ message: problems.slice(0, 20) });

      const created = await tx.student.createManyAndReturn({
        data: ready.map((row) => ({
          schoolId,
          studentNumber: row.studentNumber,
          fullName: row.fullName,
          birthDate: row.birthDate ? new Date(row.birthDate) : null,
        })),
        select: { id: true, studentNumber: true },
      });
      const idByNumber = new Map(created.map((row) => [row.studentNumber, row.id]));
      const { today } = await schoolNow(tx, schoolId);
      await tx.classStudent.createMany({
        data: ready
          .filter((row) => row.classId)
          .map((row) => ({ schoolId, classId: row.classId!, studentId: idByNumber.get(row.studentNumber)!, startDate: today })),
      });
      await audit(tx, { ...actor(auth), action: 'student.import', targetType: 'school', targetId: schoolId });
      const cards = await issueStudentCards(tx, { schoolId, studentIds: created.map((row) => row.id), userId: auth.userId });
      await audit(tx, { ...actor(auth), action: 'credential.issue', targetType: 'school', targetId: schoolId });
      return {
        created: created.length,
        cards: cards.size,
        // For printing or writing the new cards straight away.
        students: ready.map((row) => ({
          studentNumber: row.studentNumber,
          fullName: row.fullName,
          className: row.className && row.classId ? row.className : null,
          cardNumber: cards.get(idByNumber.get(row.studentNumber)!) ?? null,
        })),
      };
    });
  }

  guardians(auth: AuthContext, studentId: string) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const student = await tx.student.findFirst({ where: { AND: [studentsVisibleTo(auth), { id: studentId }] }, select: { id: true } });
      if (!student) throw new NotFoundException('Siswa tidak ditemukan.');
      const links = await tx.studentGuardian.findMany({
        where: { schoolId: scope.schoolId, studentId },
        include: { guardian: true },
      });
      return links.map((link) => ({
        guardianId: link.guardianId,
        fullName: link.guardian.fullName,
        phone: link.guardian.phone,
        relationship: link.relationship,
        isPrimary: link.isPrimary,
      }));
    });
  }

  addGuardian(auth: AuthContext, studentId: string, input: CreateGuardian) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const student = await tx.student.findUnique({
        where: { schoolId_id: { schoolId: scope.schoolId, id: studentId } },
        select: { id: true },
      });
      if (!student) throw new NotFoundException('Siswa tidak ditemukan.');

      let guardianId = input.guardianId;
      if (guardianId) {
        const existing = await tx.guardian.findUnique({ where: { schoolId_id: { schoolId: scope.schoolId, id: guardianId } } });
        if (!existing) throw new NotFoundException('Wali tidak ditemukan.');
      } else {
        if (!input.fullName) throw new BadRequestException('Nama wali wajib diisi.');
        const userId = input.account
          ? await createAccount(tx, scope.schoolId, 'GUARDIAN', { ...input.account, fullName: input.fullName })
          : undefined;
        const guardian = await tx.guardian.create({
          data: { schoolId: scope.schoolId, userId, fullName: input.fullName, phone: input.phone },
        });
        guardianId = guardian.id;
      }
      await tx.studentGuardian.create({
        data: { schoolId: scope.schoolId, studentId, guardianId, relationship: input.relationship, isPrimary: input.isPrimary },
      });
      await audit(tx, { ...actor(auth), action: 'student.guardian.add', targetType: 'student', targetId: studentId });
      return { guardianId };
    });
  }
}
