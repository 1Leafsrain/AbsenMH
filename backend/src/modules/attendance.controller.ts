// Attendance ticked by hand: one roll call a day per class and, optionally, one per subject.
// Cards at the gate (ADR 0011, 0012) and students checking in for a lesson (ADR 0013) also write these marks; a
// teacher's tick replaces either.
import { BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException, Param, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { day, localTime, schoolNow } from '../common/school-time.js';
import { date, id, text } from '../common/schemas.js';
import { Db } from '../database/db.js';
import { studentsVisibleTo } from '../students/students.service.js';
import { classAccess, count, dateProblem, noCounts, roster, STATUSES, summarize } from './attendance.js';
import { classesOf, EVERYONE, roleOf, STAFF, wholeSchool } from './scopes.js';

const MAX_PERIOD_DAYS = 400;
/** Periods up to a month also return every mark, for the printable sheet. */
const DETAIL_DAYS = 31;

const rollQuery = z.strictObject({ classId: id, date, subjectId: id.optional() });
const rollSchema = z.strictObject({
  classId: id,
  date,
  subjectId: id.optional(),
  entries: z.array(z.strictObject({ studentId: id, status: z.enum(STATUSES), note: text(200).optional() })).min(1).max(200),
});
const recapQuery = z.strictObject({ classId: id, subjectId: id.optional(), from: date.optional(), to: date.optional() });
const periodQuery = z.strictObject({ from: date, to: date });

const periodDays = (from: Date, to: Date) => Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;
function checkPeriod(from: Date, to: Date) {
  if (to < from) throw new BadRequestException('Tanggal akhir harus setelah tanggal awal.');
  if (periodDays(from, to) > MAX_PERIOD_DAYS) throw new BadRequestException(`Rentang maksimal ${MAX_PERIOD_DAYS} hari.`);
}

@Controller('attendance')
export class AttendanceController {
  constructor(private readonly db: Db) {}

  /** Classes the caller can open, and for each whether the daily and subject roll calls are theirs. */
  @Roles(...STAFF)
  @Get('classes')
  classes(@Auth() auth: AuthContext) {
    const admin = roleOf(auth) === 'SCHOOL_ADMIN';
    return this.db.run(tenant(auth), async (tx) => {
      const { today } = await schoolNow(tx, tenant(auth).schoolId);
      const rows = await tx.schoolClass.findMany({
        where: classesOf(auth),
        select: {
          id: true,
          name: true,
          academicYear: { select: { name: true, isActive: true, startDate: true } },
          homeroomTeacher: { select: { userId: true } },
          lessons: { select: { subject: { select: { id: true, name: true } }, teacher: { select: { userId: true } } } },
        },
        orderBy: [{ academicYear: { startDate: 'desc' } }, { name: 'asc' }],
        take: 500,
      });
      return {
        today: day(today),
        classes: rows.map((row) => {
          const homeroom = row.homeroomTeacher?.userId === auth.userId;
          const subjects = new Map<string, { id: string; name: string; canRecord: boolean }>();
          for (const lesson of row.lessons) {
            const mine = lesson.teacher.userId === auth.userId;
            if (!admin && !homeroom && !mine) continue;
            const known = subjects.get(lesson.subject.id);
            subjects.set(lesson.subject.id, { ...lesson.subject, canRecord: admin || mine || !!known?.canRecord });
          }
          return {
            id: row.id,
            name: row.name,
            academicYear: row.academicYear.name,
            active: row.academicYear.isActive,
            daily: admin || homeroom,
            subjects: [...subjects.values()].sort((first, second) => first.name.localeCompare(second.name)),
          };
        }),
      };
    });
  }

  @Roles(...STAFF)
  @Get('roll')
  roll(@Auth() auth: AuthContext, @Query({ schema: rollQuery }) query: z.infer<typeof rollQuery>) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      const access = await classAccess(tx, auth, query.classId, query.subjectId);
      const { today, timezone } = await schoolNow(tx, schoolId);
      const on = new Date(query.date);
      const students = await roster(tx, schoolId, query.classId, on, on);
      const studentId = { in: students.map((student) => student.id) };
      const marks = await tx.attendanceMark.findMany({
        where: { schoolId, studentId, date: on, subjectId: query.subjectId ?? null },
        select: { studentId: true, status: true, note: true, source: true, arrivedAt: true },
      });
      // The kind of notice is enough to tick the roll; the reason stays with the homeroom teacher.
      const notices = await tx.leaveRequest.findMany({
        where: { schoolId, studentId, status: { in: ['PENDING', 'APPROVED'] }, startDate: { lte: on }, endDate: { gte: on } },
        select: { studentId: true, kind: true, status: true },
      });
      const marked = new Map(marks.map((mark) => [mark.studentId, mark]));
      const noticed = new Map(notices.map((notice) => [notice.studentId, notice]));
      const problem = access.canRecord
        ? dateProblem(auth, on, today, access.schoolClass.academicYear)
        : 'Anda hanya dapat melihat. Yang mengisi adalah pengajar mata pelajaran ini.';
      return {
        date: query.date,
        className: access.schoolClass.name,
        subject: access.subject?.name ?? null,
        recorded: marks.length > 0,
        readOnlyReason: problem,
        canContactGuardians: access.canContactGuardians,
        students: students.map((student) => {
          const notice = noticed.get(student.id);
          return {
            studentId: student.id,
            fullName: student.fullName,
            studentNumber: student.studentNumber,
            status: marked.get(student.id)?.status ?? null,
            note: marked.get(student.id)?.note ?? null,
            source: marked.get(student.id)?.source ?? null,
            // When the card was tapped or the student checked in; empty for a tick by hand.
            arrivedTime: (() => {
              const arrived = marked.get(student.id)?.arrivedAt;
              return arrived ? localTime(arrived, timezone) : null;
            })(),
            leave: notice ? { kind: notice.kind, status: notice.status } : null,
          };
        }),
      };
    });
  }

  /** Writes the ticks that are sent. Corrections replace the mark and are audited per student. */
  @Roles(...STAFF)
  @Put('roll')
  saveRoll(@Auth() auth: AuthContext, @Body({ schema: rollSchema }) body: z.infer<typeof rollSchema>) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      const access = await classAccess(tx, auth, body.classId, body.subjectId);
      if (!access.canRecord) throw new ForbiddenException('Absensi ini diisi oleh pengajar mata pelajarannya.');
      const { today } = await schoolNow(tx, schoolId);
      const on = new Date(body.date);
      const problem = dateProblem(auth, on, today, access.schoolClass.academicYear);
      if (problem) throw new BadRequestException(problem);
      const ids = body.entries.map((entry) => entry.studentId);
      if (new Set(ids).size !== ids.length) throw new BadRequestException('Satu siswa hanya boleh satu kali.');
      const members = new Set((await roster(tx, schoolId, body.classId, on, on)).map((student) => student.id));
      if (ids.some((studentId) => !members.has(studentId))) {
        throw new BadRequestException('Ada siswa yang bukan anggota kelas ini pada tanggal tersebut.');
      }
      const subjectId = body.subjectId ?? null;
      const existing = await tx.attendanceMark.findMany({ where: { schoolId, studentId: { in: ids }, date: on, subjectId } });
      const previous = new Map(existing.map((mark) => [mark.studentId, mark]));
      const fresh = body.entries.filter((entry) => !previous.has(entry.studentId));
      await tx.attendanceMark.createMany({
        data: fresh.map((entry) => ({
          schoolId, classId: body.classId, studentId: entry.studentId, subjectId, date: on,
          status: entry.status, note: entry.note ?? null, recordedByUserId: auth.userId,
        })),
      });
      let changed = 0;
      for (const entry of body.entries) {
        const mark = previous.get(entry.studentId);
        if (!mark || (mark.status === entry.status && mark.note === (entry.note ?? null))) continue;
        await tx.attendanceMark.updateMany({
          where: { schoolId, id: mark.id },
          // A hand correction replaces whatever a notice had explained, so the notice no longer owns the mark.
          data: {
            classId: body.classId, status: entry.status, note: entry.note ?? null, recordedByUserId: auth.userId, leaveRequestId: null,
            // A teacher's correction takes over a mark that a card or face tap had made.
            source: 'MANUAL', deviceId: null, arrivedAt: null,
            // The tap out at the gate still stands for a student who was there; not for one marked away.
            ...(entry.status === 'PRESENT' || entry.status === 'LATE' ? {} : { departedAt: null, departureDeviceId: null }),
          },
        });
        await tx.attendanceRevision.create({
          data: {
            schoolId, markId: mark.id, previousStatus: mark.status, previousNote: mark.note,
            newStatus: entry.status, newNote: entry.note ?? null, changedByUserId: auth.userId,
          },
        });
        await audit(tx, { ...actor(auth), action: 'attendance.change', targetType: 'student', targetId: entry.studentId });
        changed += 1;
      }
      if (fresh.length || changed) {
        await audit(tx, { ...actor(auth), action: 'attendance.record', targetType: 'class', targetId: body.classId });
      }
      return { added: fresh.length, changed };
    });
  }

  /** Totals per student, for promotion decisions, printing and export. Defaults to the class's school year. */
  @Roles(...STAFF)
  @Get('recap')
  recap(@Auth() auth: AuthContext, @Query({ schema: recapQuery }) query: z.infer<typeof recapQuery>) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      const { schoolClass, subject } = await classAccess(tx, auth, query.classId, query.subjectId);
      const { today } = await schoolNow(tx, schoolId);
      const year = schoolClass.academicYear;
      const from = query.from ? new Date(query.from) : year.startDate;
      const yearSoFar = today < year.endDate ? today : year.endDate;
      const to = query.to ? new Date(query.to) : yearSoFar < from ? from : yearSoFar;
      checkPeriod(from, to);
      const marks = await tx.attendanceMark.findMany({
        where: { schoolId, classId: query.classId, subjectId: query.subjectId ?? null, date: { gte: from, lte: to } },
        select: { studentId: true, date: true, status: true },
        orderBy: { date: 'asc' },
      });
      const byStudent = new Map<string, typeof marks>();
      for (const mark of marks) byStudent.set(mark.studentId, [...(byStudent.get(mark.studentId) ?? []), mark]);
      const students = await roster(tx, schoolId, query.classId, from, to, [...byStudent.keys()]);
      const detailed = periodDays(from, to) <= DETAIL_DAYS;
      await audit(tx, { ...actor(auth), action: 'attendance.recap', targetType: 'class', targetId: query.classId });
      return {
        className: schoolClass.name,
        academicYear: year.name,
        subject: subject?.name ?? null,
        from: day(from),
        to: day(to),
        recordedDays: new Set(marks.map((mark) => day(mark.date))).size,
        students: students.map((student) => {
          const own = byStudent.get(student.id) ?? [];
          return {
            studentId: student.id,
            fullName: student.fullName,
            studentNumber: student.studentNumber,
            ...count(own),
            marks: detailed ? Object.fromEntries(own.map((mark) => [day(mark.date), mark.status])) : null,
          };
        }),
      };
    });
  }

  /** This month's daily attendance, for the dashboards: children for families, classes for staff. */
  @Roles(...EVERYONE)
  @Get('summary')
  summary(@Auth() auth: AuthContext) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    const role = roleOf(auth);
    return this.db.run(scope, async (tx) => {
      const { today } = await schoolNow(tx, schoolId);
      const from = new Date(`${day(today).slice(0, 7)}-01`);
      const period = { schoolId, subjectId: null, date: { gte: from, lte: today } };
      const tallied = (rows: { status: (typeof STATUSES)[number]; _count: number }[]) => {
        const counts = noCounts();
        for (const row of rows) counts[row.status] += row._count;
        return summarize(counts);
      };
      if (role === 'STUDENT' || role === 'GUARDIAN') {
        const students = await tx.student.findMany({
          where: studentsVisibleTo(auth), select: { id: true, fullName: true }, orderBy: { fullName: 'asc' },
        });
        const rows = await tx.attendanceMark.groupBy({
          by: ['studentId', 'status'], where: { ...period, studentId: { in: students.map((row) => row.id) } }, _count: true,
        });
        return {
          month: day(from).slice(0, 7),
          students: students.map((student) => ({ ...student, ...tallied(rows.filter((row) => row.studentId === student.id)) })),
          classes: [],
          overall: null,
        };
      }
      const classes = await tx.schoolClass.findMany({
        where: {
          ...wholeSchool(auth),
          academicYear: { isActive: true },
          ...(role === 'TEACHER' ? { homeroomTeacher: { userId: auth.userId } } : {}),
        },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
        take: 200,
      });
      const rows = await tx.attendanceMark.groupBy({
        by: ['classId', 'status', 'date'], where: { ...period, classId: { in: classes.map((row) => row.id) } }, _count: true,
      });
      return {
        month: day(from).slice(0, 7),
        students: [],
        classes: classes.map((item) => {
          const own = rows.filter((row) => row.classId === item.id);
          return { ...item, takenToday: own.some((row) => day(row.date) === day(today)), ...tallied(own) };
        }),
        overall: tallied(rows),
      };
    });
  }

  /** One student's own record, daily and per subject. */
  @Roles(...EVERYONE)
  @Get('students/:id')
  history(@Auth() auth: AuthContext, @Param('id', { schema: id }) studentId: string, @Query({ schema: periodQuery }) query: z.infer<typeof periodQuery>) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    const from = new Date(query.from);
    const to = new Date(query.to);
    checkPeriod(from, to);
    return this.db.run(scope, async (tx) => {
      const student = await tx.student.findFirst({
        where: { AND: [studentsVisibleTo(auth), { id: studentId }] }, select: { id: true, fullName: true, studentNumber: true },
      });
      if (!student) throw new NotFoundException('Siswa tidak ditemukan.');
      const marks = await tx.attendanceMark.findMany({
        where: { schoolId, studentId, date: { gte: from, lte: to } },
        select: { id: true, date: true, status: true, note: true, subject: { select: { name: true } } },
        orderBy: [{ date: 'desc' }, { createdAt: 'asc' }],
        take: 2000,
      });
      const staff = STAFF.includes(roleOf(auth));
      if (staff) await audit(tx, { ...actor(auth), action: 'attendance.student.read', targetType: 'student', targetId: studentId });
      // Corrections are shown to staff only: what a mark said before is not the family's business.
      const revisions = staff && marks.length
        ? await tx.attendanceRevision.findMany({
            where: { schoolId, markId: { in: marks.map((mark) => mark.id) } },
            orderBy: { changedAt: 'desc' },
            take: 500,
          })
        : [];
      const people = revisions.length
        ? await tx.user.findMany({ where: { id: { in: [...new Set(revisions.map((row) => row.changedByUserId))] } }, select: { id: true, fullName: true } })
        : [];
      return {
        student,
        daily: count(marks.filter((mark) => !mark.subject)),
        marks: marks.map((mark) => ({ id: mark.id, date: day(mark.date), status: mark.status, note: mark.note, subject: mark.subject?.name ?? null })),
        ...(staff
          ? {
              revisions: revisions.map((row) => ({
                markId: row.markId, previousStatus: row.previousStatus, newStatus: row.newStatus, changedAt: row.changedAt,
                changedBy: people.find((person) => person.id === row.changedByUserId)?.fullName ?? null,
              })),
            }
          : {}),
      };
    });
  }
}
