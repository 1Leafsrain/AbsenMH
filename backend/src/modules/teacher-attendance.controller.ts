// Teachers' own attendance. An administrator ticks it, or the teacher's card or face tap fills it in (see access.ts).
// A teacher can read their own record but cannot tick themselves: nobody should vouch for their own presence.
import { BadRequestException, Body, Controller, Get, NotFoundException, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { day, schoolNow } from '../common/school-time.js';
import { date, id, text } from '../common/schemas.js';
import { Db } from '../database/db.js';
import { count, noCounts, STATUSES, summarize } from './attendance.js';
import { ADMIN } from './scopes.js';

const MAX_DAYS = 400;
const dayQuery = z.strictObject({ date });
const periodQuery = z.strictObject({ from: date.optional(), to: date.optional() });
const saveSchema = z.strictObject({
  date,
  entries: z.array(z.strictObject({ teacherId: id, status: z.enum(STATUSES), note: text(200).optional() })).min(1).max(500),
});

const shown = {
  status: true, checkInAt: true, checkOutAt: true, note: true, source: true,
} as const;

function period(query: z.infer<typeof periodQuery>, today: Date) {
  const to = query.to ? new Date(query.to) : today;
  const from = query.from ? new Date(query.from) : new Date(to.getTime() - 29 * 86_400_000);
  if (to < from) throw new BadRequestException('Tanggal akhir harus setelah tanggal awal.');
  if ((to.getTime() - from.getTime()) / 86_400_000 + 1 > MAX_DAYS) throw new BadRequestException(`Rentang maksimal ${MAX_DAYS} hari.`);
  return { from, to };
}

@Controller('teacher-attendance')
export class TeacherAttendanceController {
  constructor(private readonly db: Db) {}

  @Roles(...ADMIN)
  @Get('day')
  dayOf(@Auth() auth: AuthContext, @Query({ schema: dayQuery }) query: z.infer<typeof dayQuery>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const on = new Date(query.date);
      const teachers = await tx.teacher.findMany({
        where: { schoolId: scope.schoolId },
        select: { id: true, fullName: true, employeeNumber: true, attendance: { where: { date: on }, select: shown } },
        orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
        take: 500,
      });
      return {
        date: query.date,
        teachers: teachers.map(({ attendance, ...teacher }) => ({ teacherId: teacher.id, fullName: teacher.fullName, employeeNumber: teacher.employeeNumber, record: attendance[0] ?? null })),
      };
    });
  }

  /** Writes the ticks that are sent. A change to an existing record is audited per teacher. */
  @Roles(...ADMIN)
  @Put()
  save(@Auth() auth: AuthContext, @Body({ schema: saveSchema }) body: z.infer<typeof saveSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const { today } = await schoolNow(tx, scope.schoolId);
      const on = new Date(body.date);
      if (on > today) throw new BadRequestException('Absensi tidak dapat diisi untuk tanggal yang belum tiba.');
      const ids = body.entries.map((entry) => entry.teacherId);
      if (new Set(ids).size !== ids.length) throw new BadRequestException('Satu guru hanya boleh satu kali.');
      const known = new Set((await tx.teacher.findMany({ where: { schoolId: scope.schoolId, id: { in: ids } }, select: { id: true } })).map((teacher) => teacher.id));
      if (ids.some((teacherId) => !known.has(teacherId))) throw new NotFoundException('Ada guru yang tidak ditemukan.');

      const existing = new Map((await tx.teacherAttendance.findMany({ where: { schoolId: scope.schoolId, date: on, teacherId: { in: ids } } })).map((row) => [row.teacherId, row]));
      const fresh = body.entries.filter((entry) => !existing.has(entry.teacherId));
      await tx.teacherAttendance.createMany({
        data: fresh.map((entry) => ({ schoolId: scope.schoolId, teacherId: entry.teacherId, date: on, status: entry.status, note: entry.note ?? null, recordedByUserId: auth.userId })),
      });
      let changed = 0;
      for (const entry of body.entries) {
        const row = existing.get(entry.teacherId);
        if (!row || (row.status === entry.status && row.note === (entry.note ?? null))) continue;
        await tx.teacherAttendance.update({
          where: { id: row.id },
          // A hand correction takes over a record that a tap had made; the tap itself stays in the event log.
          data: { status: entry.status, note: entry.note ?? null, recordedByUserId: auth.userId, source: 'MANUAL', deviceId: null },
        });
        await audit(tx, { ...actor(auth), action: 'teacher_attendance.change', targetType: 'teacher', targetId: entry.teacherId });
        changed += 1;
      }
      if (fresh.length || changed) await audit(tx, { ...actor(auth), action: 'teacher_attendance.record', targetType: 'date', targetId: body.date });
      return { added: fresh.length, changed };
    });
  }

  /** The teacher's own days. */
  @Roles('TEACHER')
  @Get('mine')
  mine(@Auth() auth: AuthContext, @Query({ schema: periodQuery }) query: z.infer<typeof periodQuery>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const { today } = await schoolNow(tx, scope.schoolId);
      const { from, to } = period(query, today);
      const teacher = await tx.teacher.findFirst({ where: { schoolId: scope.schoolId, userId: auth.userId }, select: { id: true } });
      if (!teacher) throw new NotFoundException('Profil guru belum terhubung.');
      const rows = await tx.teacherAttendance.findMany({
        where: { schoolId: scope.schoolId, teacherId: teacher.id, date: { gte: from, lte: to } },
        select: { date: true, ...shown },
        orderBy: { date: 'desc' },
      });
      return { from: day(from), to: day(to), summary: count(rows), days: rows.map((row) => ({ ...row, date: day(row.date) })) };
    });
  }

  @Roles(...ADMIN)
  @Get('recap')
  recap(@Auth() auth: AuthContext, @Query({ schema: periodQuery }) query: z.infer<typeof periodQuery>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const { today } = await schoolNow(tx, scope.schoolId);
      const { from, to } = period(query, today);
      const teachers = await tx.teacher.findMany({
        where: { schoolId: scope.schoolId },
        select: { id: true, fullName: true, employeeNumber: true, attendance: { where: { date: { gte: from, lte: to } }, select: { status: true } } },
        orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
        take: 500,
      });
      return {
        from: day(from),
        to: day(to),
        teachers: teachers.map(({ attendance, ...teacher }) => {
          const counts = noCounts();
          for (const row of attendance) counts[row.status] += 1;
          return { teacherId: teacher.id, fullName: teacher.fullName, employeeNumber: teacher.employeeNumber, ...summarize(counts) };
        }),
      };
    });
  }
}
