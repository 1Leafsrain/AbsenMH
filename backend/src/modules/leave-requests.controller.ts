// Sick and permission notices. Families send them, the homeroom teacher or an administrator decides.
// The reason may describe a child's health, so only those people and the family can read it.
import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { day, schoolNow } from '../common/school-time.js';
import { date, id, text } from '../common/schemas.js';
import { perSession } from '../common/throttle.js';
import { Db, type Tx } from '../database/db.js';
import type { LeaveKind } from '../generated/prisma/client.js';
import { studentsVisibleTo } from '../students/students.service.js';
import { EVERYONE, roleOf, STAFF, wholeSchool } from './scopes.js';

const MAX_LENGTH_DAYS = 31;
const leaveSchema = z
  .strictObject({ studentId: id, kind: z.enum(['SICK', 'EXCUSED']), startDate: date, endDate: date, reason: text(500) })
  .refine((body) => body.endDate >= body.startDate, { message: 'Tanggal selesai harus setelah tanggal mulai.' });
const reviewSchema = z.strictObject({ approve: z.boolean(), note: text(300).optional() });
const listQuery = z.strictObject({ status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional() });

/** An approved notice explains absences already ticked; other marks are what the teacher saw and stay. */
function explainAbsences(tx: Tx, schoolId: string, notice: { studentId: string; kind: LeaveKind; startDate: Date; endDate: Date }) {
  return tx.attendanceMark.updateMany({
    where: { schoolId, studentId: notice.studentId, status: 'ABSENT', date: { gte: notice.startDate, lte: notice.endDate } },
    data: { status: notice.kind },
  });
}

@Controller('leave-requests')
export class LeaveRequestsController {
  constructor(private readonly db: Db) {}

  /** Students the caller may send a notice for: their own, their children, or their homeroom class. */
  @Roles(...EVERYONE)
  @Get('students')
  students(@Auth() auth: AuthContext) {
    return this.db.run(tenant(auth), (tx) =>
      tx.student.findMany({
        where: { AND: [studentsVisibleTo(auth), { status: 'ACTIVE' }] },
        select: { id: true, fullName: true, studentNumber: true },
        orderBy: { fullName: 'asc' },
        take: 2000,
      }),
    );
  }

  @Roles(...EVERYONE)
  @Get()
  list(@Auth() auth: AuthContext, @Query({ schema: listQuery }) query: z.infer<typeof listQuery>) {
    const scope = tenant(auth);
    const staff = STAFF.includes(roleOf(auth));
    return this.db.run(scope, async (tx) => {
      const rows = await tx.leaveRequest.findMany({
        where: { ...wholeSchool(auth), status: query.status, student: studentsVisibleTo(auth) },
        include: {
          student: {
            select: { fullName: true, studentNumber: true, classes: { where: { endDate: null }, select: { schoolClass: { select: { name: true } } } } },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 100,
      });
      if (staff && rows.length) await audit(tx, { ...actor(auth), action: 'leave.list', targetType: 'school', targetId: scope.schoolId });
      return rows.map((row) => ({
        id: row.id,
        studentId: row.studentId,
        studentName: row.student.fullName,
        studentNumber: row.student.studentNumber,
        className: row.student.classes[0]?.schoolClass.name ?? null,
        kind: row.kind,
        startDate: day(row.startDate),
        endDate: day(row.endDate),
        reason: row.reason,
        status: row.status,
        reviewNote: row.reviewNote,
        canReview: staff && row.status === 'PENDING',
        canWithdraw: row.requestedByUserId === auth.userId && row.status === 'PENDING',
      }));
    });
  }

  /** A notice written by staff, for example after a phone call, counts as approved at once. */
  @Roles(...EVERYONE)
  @Throttle(perSession(20))
  @Post()
  create(@Auth() auth: AuthContext, @Body({ schema: leaveSchema }) body: z.infer<typeof leaveSchema>) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    const staff = STAFF.includes(roleOf(auth));
    const startDate = new Date(body.startDate);
    const endDate = new Date(body.endDate);
    if ((endDate.getTime() - startDate.getTime()) / 86_400_000 >= MAX_LENGTH_DAYS) {
      throw new BadRequestException(`Satu pengajuan paling lama ${MAX_LENGTH_DAYS} hari.`);
    }
    return this.db.run(scope, async (tx) => {
      const student = await tx.student.findFirst({ where: { AND: [studentsVisibleTo(auth), { id: body.studentId }] }, select: { id: true } });
      if (!student) throw new NotFoundException('Siswa tidak ditemukan.');
      const { today } = await schoolNow(tx, schoolId);
      const offset = (value: Date) => Math.round((value.getTime() - today.getTime()) / 86_400_000);
      const earliest = staff ? -90 : -7;
      const latest = staff ? 90 : 30;
      if (offset(startDate) < earliest || offset(endDate) > latest) {
        throw new BadRequestException(`Tanggal harus antara ${-earliest} hari yang lalu dan ${latest} hari ke depan.`);
      }
      const overlap = await tx.leaveRequest.findFirst({
        where: { schoolId, studentId: student.id, status: { in: ['PENDING', 'APPROVED'] }, startDate: { lte: endDate }, endDate: { gte: startDate } },
        select: { id: true },
      });
      if (overlap) throw new ConflictException('Sudah ada pengajuan yang mencakup tanggal tersebut.');
      const notice = { studentId: student.id, kind: body.kind, startDate, endDate };
      const created = await tx.leaveRequest.create({
        data: {
          schoolId, ...notice, reason: body.reason, requestedByUserId: auth.userId,
          ...(staff ? { status: 'APPROVED', reviewedByUserId: auth.userId, reviewedAt: new Date() } : {}),
        },
        select: { id: true, status: true },
      });
      if (staff) await explainAbsences(tx, schoolId, notice);
      await audit(tx, { ...actor(auth), action: 'leave.create', targetType: 'leave_request', targetId: created.id });
      return created;
    });
  }

  @Roles(...STAFF)
  @Post(':id/review')
  @HttpCode(200)
  review(@Auth() auth: AuthContext, @Param('id', { schema: id }) requestId: string, @Body({ schema: reviewSchema }) body: z.infer<typeof reviewSchema>) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      const notice = await tx.leaveRequest.findFirst({ where: { schoolId, id: requestId, student: studentsVisibleTo(auth) } });
      if (!notice) throw new NotFoundException('Pengajuan tidak ditemukan.');
      const status = body.approve ? ('APPROVED' as const) : ('REJECTED' as const);
      const { count } = await tx.leaveRequest.updateMany({
        where: { schoolId, id: requestId, status: 'PENDING' },
        data: { status, reviewNote: body.note ?? null, reviewedByUserId: auth.userId, reviewedAt: new Date() },
      });
      if (!count) throw new ConflictException('Pengajuan ini sudah diputuskan.');
      if (body.approve) await explainAbsences(tx, schoolId, notice);
      await audit(tx, { ...actor(auth), action: body.approve ? 'leave.approve' : 'leave.reject', targetType: 'leave_request', targetId: requestId });
      return { status };
    });
  }

  /** Only the sender can take a notice back, and only before anyone has decided on it. */
  @Roles(...EVERYONE)
  @Delete(':id')
  withdraw(@Auth() auth: AuthContext, @Param('id', { schema: id }) requestId: string) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const { count } = await tx.leaveRequest.deleteMany({
        where: { ...wholeSchool(auth), id: requestId, requestedByUserId: auth.userId, status: 'PENDING' },
      });
      if (!count) throw new NotFoundException('Pengajuan tidak ditemukan atau sudah diputuskan.');
      await audit(tx, { ...actor(auth), action: 'leave.withdraw', targetType: 'leave_request', targetId: requestId });
      return { deleted: true };
    });
  }
}
