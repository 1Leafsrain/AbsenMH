import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { audit } from '../audit/audit.js';
import { createAccount } from '../auth/accounts.js';
import { actor, type AuthContext, tenant } from '../auth/context.js';
import { Page } from '../common/http.js';
import { Db } from '../database/db.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { CreateGuardian, CreateStudent, ListStudents, UpdateStudent } from './students.schemas.js';

const activeClass = {
  where: { endDate: null },
  select: { schoolClass: { select: { id: true, name: true } } },
} satisfies Prisma.Student$classesArgs;

const summary = {
  id: true,
  studentNumber: true,
  fullName: true,
  status: true,
  birthDate: true,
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
function visibleTo(auth: AuthContext): Prisma.StudentWhereInput {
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
        visibleTo(auth),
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
      const student = await tx.student.findFirst({ where: { AND: [visibleTo(auth), { id: studentId }] }, select: summary });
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
      return toStudent(student);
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

  guardians(auth: AuthContext, studentId: string) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const student = await tx.student.findFirst({ where: { AND: [visibleTo(auth), { id: studentId }] }, select: { id: true } });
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
