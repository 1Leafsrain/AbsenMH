// What is happening at the school gates today, for the administrator's live screen, and the queue of messages to
// guardians that taps have written.
import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { Page } from '../common/http.js';
import { day, DEFAULT_SCHOOL_DAYS, instantAt, isSchoolDay, localTime, schoolNow } from '../common/school-time.js';
import { date as isoDate, id } from '../common/schemas.js';
import { Db } from '../database/db.js';
import { ADMIN } from './scopes.js';

/** A device that called in within this time counts as online. */
const ONLINE_MS = 2 * 60_000;
const RECENT_TAPS = 50;

const messageStatus = z.enum(['PENDING', 'SENT', 'FAILED', 'SKIPPED']);
const messagesQuery = z.strictObject({
  date: isoDate.optional(),
  status: messageStatus.optional(),
  cursor: id.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});
const summaryQuery = z.strictObject({ date: isoDate.optional() });

@Controller('gate')
export class GateController {
  constructor(private readonly db: Db) {}

  /** Today's counts, the latest taps and which gates are online. The screen asks again every few seconds. */
  @Roles(...ADMIN)
  @Get('live')
  live(@Auth() auth: AuthContext) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      const { today, time, timezone } = await schoolNow(tx, schoolId);
      const date = day(today);
      const settings = await tx.schoolSetting.findUnique({
        where: { schoolId },
        select: { attendanceStart: true, lateAfterMinutes: true, departureStart: true, dismissalTime: true, schoolDays: true },
      });
      const daily = { schoolId, date: today, subjectId: null };

      const students = await tx.classStudent.count({
        where: { schoolId, endDate: null, student: { status: 'ACTIVE' }, schoolClass: { academicYear: { startDate: { lte: today }, endDate: { gte: today } } } },
      });
      const byStatus = await tx.attendanceMark.groupBy({ by: ['status'], where: daily, _count: { _all: true } });
      const count = (status: string) => byStatus.find((row) => row.status === status)?._count._all ?? 0;
      const marked = byStatus.reduce((sum, row) => sum + row._count._all, 0);
      const departed = await tx.attendanceMark.count({ where: { ...daily, departedAt: { not: null } } });
      const leftEarly = settings?.dismissalTime
        ? await tx.attendanceMark.count({ where: { ...daily, departedAt: { not: null, lt: instantAt(date, settings.dismissalTime, timezone) } } })
        : 0;

      const recent = await tx.accessEvent.findMany({
        where: { schoolId, occurredAt: { gte: instantAt(date, '00:00', timezone) } },
        orderBy: [{ occurredAt: 'desc' }, { id: 'asc' }],
        take: RECENT_TAPS,
        select: {
          id: true, identifier: true, direction: true, occurredAt: true, result: true, effect: true, simulated: true,
          device: { select: { name: true, location: true } },
          student: { select: { fullName: true, classes: { where: { endDate: null }, take: 1, select: { schoolClass: { select: { name: true } } } } } },
          teacher: { select: { fullName: true } },
        },
      });
      const devices = await tx.attendanceDevice.findMany({
        where: { schoolId, revokedAt: null },
        select: { id: true, name: true, kind: true, location: true, simulated: true, lastSeenAt: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      });
      const now = Date.now();

      return {
        date,
        time,
        /** Off days record no arrivals, so "not yet recorded" means nothing on them. */
        schoolDay: isSchoolDay(settings?.schoolDays, today),
        settings: {
          schoolDays: settings?.schoolDays ?? DEFAULT_SCHOOL_DAYS,
          attendanceStart: settings?.attendanceStart ?? null,
          lateAfterMinutes: settings?.lateAfterMinutes ?? 15,
          departureStart: settings?.departureStart ?? null,
          dismissalTime: settings?.dismissalTime ?? null,
        },
        counts: {
          students,
          present: count('PRESENT'),
          late: count('LATE'),
          sick: count('SICK'),
          excused: count('EXCUSED'),
          absent: count('ABSENT'),
          notYet: Math.max(0, students - marked),
          departed,
          leftEarly,
        },
        recent: recent.map(({ student, teacher, ...row }) => ({
          ...row,
          time: localTime(row.occurredAt, timezone),
          holder: student?.fullName ?? teacher?.fullName ?? null,
          holderType: student ? 'STUDENT' : teacher ? 'TEACHER' : null,
          className: student?.classes[0]?.schoolClass.name ?? null,
        })),
        devices: devices.map((device) => ({ ...device, online: !!device.lastSeenAt && now - device.lastSeenAt.getTime() < ONLINE_MS })),
      };
    });
  }
}

@Controller('guardian-messages')
export class GuardianMessagesController {
  constructor(private readonly db: Db) {}

  /** Messages for one day (default: today), newest first. */
  @Roles(...ADMIN)
  @Get()
  list(@Auth() auth: AuthContext, @Query({ schema: messagesQuery }) query: z.infer<typeof messagesQuery>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const on = query.date ? new Date(query.date) : (await schoolNow(tx, scope.schoolId)).today;
      const rows = await tx.guardianMessage.findMany({
        where: { schoolId: scope.schoolId, date: on, ...(query.status ? { status: query.status } : {}) },
        select: {
          id: true, kind: true, status: true, phone: true, body: true, simulated: true, attempts: true, lastError: true, createdAt: true, sentAt: true,
          student: { select: { fullName: true } },
          guardian: { select: { fullName: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: query.limit + 1,
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      });
      const items = rows.slice(0, query.limit);
      return new Page(items, rows.length > query.limit ? items[items.length - 1].id : null);
    });
  }

  /** How many messages of the day are in each state. */
  @Roles(...ADMIN)
  @Get('summary')
  summary(@Auth() auth: AuthContext, @Query({ schema: summaryQuery }) query: z.infer<typeof summaryQuery>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const on = query.date ? new Date(query.date) : (await schoolNow(tx, scope.schoolId)).today;
      const rows = await tx.guardianMessage.groupBy({ by: ['status'], where: { schoolId: scope.schoolId, date: on }, _count: { _all: true } });
      const count = (status: string) => rows.find((row) => row.status === status)?._count._all ?? 0;
      return { date: day(on), pending: count('PENDING'), sent: count('SENT'), failed: count('FAILED'), skipped: count('SKIPPED') };
    });
  }
}
