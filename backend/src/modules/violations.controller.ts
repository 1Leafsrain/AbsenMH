// Student violations (pelanggaran). Staff report, the homeroom teacher or an administrator closes, and families
// can read what concerns their own child. An entry is never deleted: a wrong one is dismissed with a reason.
import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { Page } from '../common/http.js';
import { day, schoolNow } from '../common/school-time.js';
import { date, id, text } from '../common/schemas.js';
import { Db, type Tx } from '../database/db.js';
import type { Prisma } from '../generated/prisma/client.js';
import { studentsVisibleTo } from '../students/students.service.js';
import { classesOf, EVERYONE, roleOf, STAFF, wholeSchool } from './scopes.js';

const severity = z.enum(['LIGHT', 'MEDIUM', 'HEAVY']);
const fields = {
  category: text(60),
  title: text(150),
  description: text(2000).optional(),
  severity,
  points: z.number().int().min(1).max(100),
  date,
};
const createSchema = z.strictObject({ studentId: id, ...fields });
const updateSchema = z.strictObject(fields);
const closeSchema = z.strictObject({ note: text(500) });
const listQuery = z.strictObject({
  cursor: id.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  studentId: id.optional(),
  status: z.enum(['OPEN', 'RESOLVED', 'DISMISSED']).optional(),
});
const summaryQuery = z.strictObject({ studentId: id.optional() });

/** Families never see an entry that was dismissed as a mistake. */
function visibleTo(auth: AuthContext): Prisma.ViolationWhereInput {
  const school = wholeSchool(auth);
  switch (roleOf(auth)) {
    case 'SCHOOL_ADMIN':
      return school;
    case 'TEACHER':
      return { ...school, OR: [{ reportedByUserId: auth.userId }, { student: studentsVisibleTo(auth) }] };
    default:
      return { ...school, status: { not: 'DISMISSED' }, student: studentsVisibleTo(auth) };
  }
}

const studentCard = { select: { id: true, fullName: true, studentNumber: true } } as const;

@Controller('violations')
export class ViolationsController {
  constructor(private readonly db: Db) {}

  @Roles(...EVERYONE)
  @Get()
  list(@Auth() auth: AuthContext, @Query({ schema: listQuery }) query: z.infer<typeof listQuery>) {
    const scope = tenant(auth);
    const staff = roleOf(auth) === 'SCHOOL_ADMIN' || roleOf(auth) === 'TEACHER';
    return this.db.run(scope, async (tx) => {
      const rows = await tx.violation.findMany({
        where: { AND: [visibleTo(auth), query.studentId ? { studentId: query.studentId } : {}, query.status ? { status: query.status } : {}] },
        select: {
          id: true, category: true, title: true, description: true, severity: true, points: true, date: true, status: true,
          closeNote: true, closedAt: true, reportedByUserId: true, createdAt: true, student: studentCard,
        },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
        take: query.limit + 1,
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      });
      const items = rows.slice(0, query.limit);
      // The reporter's name is for staff; a family sees what happened, not who wrote it down.
      const names = staff
        ? new Map((await tx.user.findMany({ where: { id: { in: [...new Set(items.map((row) => row.reportedByUserId))] } }, select: { id: true, fullName: true } })).map((user) => [user.id, user.fullName]))
        : new Map<string, string>();
      return new Page(
        items.map(({ reportedByUserId, ...row }) => ({
          ...row,
          date: day(row.date),
          reportedBy: names.get(reportedByUserId) ?? null,
          mine: reportedByUserId === auth.userId,
        })),
        rows.length > query.limit ? items[items.length - 1].id : null,
      );
    });
  }

  /** Points per student, counting only entries that still stand. Families see their own children. */
  @Roles(...EVERYONE)
  @Get('summary')
  summary(@Auth() auth: AuthContext, @Query({ schema: summaryQuery }) query: z.infer<typeof summaryQuery>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const grouped = await tx.violation.groupBy({
        by: ['studentId'],
        where: { AND: [visibleTo(auth), { status: { not: 'DISMISSED' } }, query.studentId ? { studentId: query.studentId } : {}] },
        _sum: { points: true },
        _count: { _all: true },
        orderBy: [{ _sum: { points: 'desc' } }, { studentId: 'asc' }],
        take: 100,
      });
      const students = await tx.student.findMany({ where: { schoolId: scope.schoolId, id: { in: grouped.map((row) => row.studentId) } }, ...studentCard });
      const byId = new Map(students.map((student) => [student.id, student]));
      return grouped.map((row) => ({ student: byId.get(row.studentId) ?? null, points: row._sum.points ?? 0, count: row._count._all }));
    });
  }

  @Roles(...STAFF)
  @Post()
  create(@Auth() auth: AuthContext, @Body({ schema: createSchema }) body: z.infer<typeof createSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      await this.mayReportOn(tx, auth, body.studentId);
      const { today } = await schoolNow(tx, scope.schoolId);
      const on = new Date(body.date);
      if (on > today) throw new BadRequestException('Tanggal pelanggaran tidak boleh di masa depan.');
      const { studentId, description, ...rest } = body;
      const row = await tx.violation.create({
        data: { ...rest, date: on, description: description ?? null, schoolId: scope.schoolId, studentId, reportedByUserId: auth.userId },
        select: { id: true },
      });
      await audit(tx, { ...actor(auth), action: 'violation.create', targetType: 'violation', targetId: row.id });
      return row;
    });
  }

  /** The reporter may fix their own entry while it is open; an administrator may fix any open entry. */
  @Roles(...STAFF)
  @Put(':id')
  update(@Auth() auth: AuthContext, @Param('id', { schema: id }) violationId: string, @Body({ schema: updateSchema }) body: z.infer<typeof updateSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const row = await this.find(tx, auth, violationId);
      if (row.status !== 'OPEN') throw new BadRequestException('Pelanggaran yang sudah ditutup tidak dapat diubah.');
      if (roleOf(auth) !== 'SCHOOL_ADMIN' && row.reportedByUserId !== auth.userId) throw new ForbiddenException('Hanya pelapor atau admin yang dapat mengubahnya.');
      const { today } = await schoolNow(tx, scope.schoolId);
      const on = new Date(body.date);
      if (on > today) throw new BadRequestException('Tanggal pelanggaran tidak boleh di masa depan.');
      await tx.violation.update({
        where: { schoolId_id: { schoolId: scope.schoolId, id: violationId } },
        data: { ...body, date: on, description: body.description ?? null },
      });
      await audit(tx, { ...actor(auth), action: 'violation.update', targetType: 'violation', targetId: violationId });
      return { updated: true };
    });
  }

  /** The homeroom teacher or an administrator records that the matter has been dealt with. */
  @Roles(...STAFF)
  @Post(':id/resolve')
  @HttpCode(200)
  resolve(@Auth() auth: AuthContext, @Param('id', { schema: id }) violationId: string, @Body({ schema: closeSchema }) body: z.infer<typeof closeSchema>) {
    return this.close(auth, violationId, body.note, 'RESOLVED');
  }

  /** Only an administrator can call an entry a mistake. It stays on record, hidden from the family. */
  @Roles('SCHOOL_ADMIN')
  @Post(':id/dismiss')
  @HttpCode(200)
  dismiss(@Auth() auth: AuthContext, @Param('id', { schema: id }) violationId: string, @Body({ schema: closeSchema }) body: z.infer<typeof closeSchema>) {
    return this.close(auth, violationId, body.note, 'DISMISSED');
  }

  private close(auth: AuthContext, violationId: string, note: string, status: 'RESOLVED' | 'DISMISSED') {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const row = await this.find(tx, auth, violationId);
      if (status === 'RESOLVED' && roleOf(auth) === 'TEACHER') {
        // A teacher closes only what concerns their homeroom class, not an entry they merely wrote about another class.
        const homeroom = await tx.student.findFirst({ where: { AND: [studentsVisibleTo(auth), { id: row.studentId }] }, select: { id: true } });
        if (!homeroom) throw new ForbiddenException('Hanya wali kelas atau admin yang dapat menutup pelanggaran ini.');
      }
      const done = await tx.violation.updateMany({
        where: { schoolId: scope.schoolId, id: violationId, status: 'OPEN' },
        data: { status, closeNote: note, closedAt: new Date(), closedByUserId: auth.userId },
      });
      if (done.count !== 1) throw new BadRequestException('Pelanggaran ini sudah ditutup.');
      await audit(tx, { ...actor(auth), action: status === 'RESOLVED' ? 'violation.resolve' : 'violation.dismiss', targetType: 'violation', targetId: violationId });
      return { status };
    });
  }

  private async find(tx: Tx, auth: AuthContext, violationId: string) {
    const row = await tx.violation.findFirst({
      where: { AND: [visibleTo(auth), { id: violationId }] },
      select: { id: true, status: true, studentId: true, reportedByUserId: true },
    });
    if (!row) throw new NotFoundException('Pelanggaran tidak ditemukan.');
    return row;
  }

  /** A teacher reports only about students of classes they teach or lead; an administrator about anyone in the school. */
  private async mayReportOn(tx: Tx, auth: AuthContext, studentId: string) {
    const { schoolId } = tenant(auth);
    const where: Prisma.StudentWhereInput =
      roleOf(auth) === 'SCHOOL_ADMIN' ? { schoolId, id: studentId } : { schoolId, id: studentId, classes: { some: { endDate: null, schoolClass: classesOf(auth) } } };
    if (!(await tx.student.findFirst({ where, select: { id: true } }))) throw new NotFoundException('Siswa tidak ditemukan.');
  }
}
