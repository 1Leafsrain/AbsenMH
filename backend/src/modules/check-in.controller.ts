// Students marking themselves present for the lesson that is running, when their school allows it. The subject's
// teacher can still tick or correct the same roll call by hand. A student must first be present at school that day
// (tapped in at the gate, or marked present by the homeroom teacher) and not yet gone home, so an account lent to a
// friend cannot check in from elsewhere. See ADR 0013.
import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Post } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { day, isoWeekday, isSchoolDay, localTime, minutesOf, schoolNow } from '../common/school-time.js';
import { id } from '../common/schemas.js';
import { Db, type Tx } from '../database/db.js';
import { ownStudent } from './scopes.js';

/** Check-in opens this many minutes before a lesson starts and closes when it ends. */
export const OPENS_BEFORE_MINUTES = 10;

const checkInSchema = z.strictObject({ lessonId: id });

export type LessonState = 'UPCOMING' | 'OPEN' | 'CLOSED';

/** Where a school-local clock time (HH:MM) falls against a lesson. */
export function lessonState(time: string, lesson: { startTime: string; endTime: string }): LessonState {
  const now = minutesOf(time);
  if (now < minutesOf(lesson.startTime) - OPENS_BEFORE_MINUTES) return 'UPCOMING';
  if (now > minutesOf(lesson.endTime)) return 'CLOSED';
  return 'OPEN';
}

const notHere: Record<string, string> = { SICK: 'Sakit', EXCUSED: 'Izin', ABSENT: 'Alpa' };

/** Why a student who is not at school today cannot check in for a lesson, or null when they are. */
export function presenceProblem(daily: { status: string; departedAt: Date | null } | null, schoolDay = true): string | null {
  // On a day off the gate records nothing; a homeroom teacher may still mark the class present for a make-up day.
  if (!daily && !schoolDay) return 'Hari ini bukan hari sekolah. Absen pelajaran bisa dipakai bila wali kelas mencatat Anda hadir.';
  if (!daily) return 'Tempelkan kartu Anda di gerbang dulu. Absen pelajaran baru bisa dipakai setelah Anda tercatat hadir di sekolah hari ini.';
  if (notHere[daily.status]) return `Anda tercatat ${notHere[daily.status]} hari ini, jadi tidak bisa absen pelajaran. Hubungi wali kelas bila ini keliru.`;
  if (daily.departedAt) return 'Anda sudah tercatat pulang hari ini.';
  return null;
}


async function context(tx: Tx, auth: AuthContext) {
  const { schoolId } = tenant(auth);
  const student = await ownStudent(tx, auth);
  const settings = await tx.schoolSetting.findUnique({ where: { schoolId }, select: { studentCheckIn: true, lateAfterMinutes: true, schoolDays: true } });
  const now = await schoolNow(tx, schoolId);
  const schoolClass = student.classId
    ? await tx.schoolClass.findFirst({
        where: { schoolId, id: student.classId },
        select: { id: true, name: true, academicYear: { select: { startDate: true, endDate: true } } },
      })
    : null;
  const inYear = !!schoolClass && now.today >= schoolClass.academicYear.startDate && now.today <= schoolClass.academicYear.endDate;
  // Today's daily mark: from the gate, or from the homeroom teacher for a student who forgot their card.
  const daily = await tx.attendanceMark.findFirst({
    where: { schoolId, studentId: student.id, date: now.today, subjectId: null },
    select: { status: true, source: true, arrivedAt: true, departedAt: true },
  });
  const schoolDay = isSchoolDay(settings?.schoolDays, now.today);
  return { schoolId, student, schoolClass, inYear, daily, schoolDay, enabled: settings?.studentCheckIn ?? false, lateAfterMinutes: settings?.lateAfterMinutes ?? 15, ...now };
}

@Controller('attendance/check-in')
export class LessonCheckInController {
  constructor(private readonly db: Db) {}

  /** Today's lessons of the student's class, whether each is open for checking in, and what is already recorded. */
  @Roles('STUDENT')
  @Get()
  today(@Auth() auth: AuthContext) {
    return this.db.run(tenant(auth), async (tx) => {
      const { schoolId, student, schoolClass, inYear, daily, schoolDay, enabled, today, time, timezone } = await context(tx, auth);
      const lessons = schoolClass
        ? await tx.lesson.findMany({
            where: { schoolId, classId: schoolClass.id, weekday: isoWeekday(today) },
            select: { id: true, startTime: true, endTime: true, room: true, subject: { select: { id: true, name: true } }, teacher: { select: { fullName: true } } },
            orderBy: [{ startTime: 'asc' }, { id: 'asc' }],
          })
        : [];
      const marks = lessons.length
        ? await tx.attendanceMark.findMany({
            where: { schoolId, studentId: student.id, date: today, subjectId: { in: lessons.map((lesson) => lesson.subject.id) } },
            select: { subjectId: true, status: true, source: true, arrivedAt: true },
          })
        : [];
      const bySubject = new Map(marks.map((mark) => [mark.subjectId, mark]));
      return {
        enabled,
        date: day(today),
        time,
        className: schoolClass?.name ?? null,
        arrival: daily
          ? {
              status: daily.status,
              source: daily.source,
              time: daily.arrivedAt ? localTime(daily.arrivedAt, timezone) : null,
              leftTime: daily.departedAt ? localTime(daily.departedAt, timezone) : null,
            }
          : null,
        // Why no lesson can be checked into today, when that is the case for all of them.
        blocked: !enabled
          ? 'Sekolah tidak memakai absen mandiri. Absensi pelajaran diisi oleh guru pengajar.'
          : !schoolClass
            ? 'Anda belum terdaftar di kelas mana pun.'
            : !inYear
              ? 'Hari ini di luar tahun ajaran kelas Anda.'
              : presenceProblem(daily, schoolDay),
        lessons: lessons.map((lesson) => {
          const mark = bySubject.get(lesson.subject.id);
          return {
            id: lesson.id,
            subject: lesson.subject.name,
            teacher: lesson.teacher.fullName,
            startTime: lesson.startTime,
            endTime: lesson.endTime,
            room: lesson.room,
            state: lessonState(time, lesson),
            mark: mark ? { status: mark.status, source: mark.source, time: mark.arrivedAt ? localTime(mark.arrivedAt, timezone) : null } : null,
          };
        }),
      };
    });
  }

  /**
   * Marks the student present (or late, past the school's grace period) for a lesson of their class that is running
   * now, once they are present at school today. A mark that already exists, the student's own or the teacher's, is
   * left as it is.
   */
  @Roles('STUDENT')
  @Post()
  @HttpCode(200)
  checkIn(@Auth() auth: AuthContext, @Body({ schema: checkInSchema }) body: z.infer<typeof checkInSchema>) {
    return this.db.run(tenant(auth), async (tx) => {
      const { schoolId, student, schoolClass, inYear, daily, schoolDay, enabled, lateAfterMinutes, today, time } = await context(tx, auth);
      if (!enabled) throw new ForbiddenException('Sekolah tidak memakai absen mandiri. Absensi pelajaran diisi oleh guru pengajar.');
      if (!schoolClass) throw new BadRequestException('Anda belum terdaftar di kelas mana pun.');
      const lesson = await tx.lesson.findFirst({
        where: { schoolId, id: body.lessonId, classId: schoolClass.id },
        select: { id: true, weekday: true, startTime: true, endTime: true, subjectId: true },
      });
      if (!lesson) throw new NotFoundException('Pelajaran ini tidak ada di jadwal kelas Anda.');
      if (lesson.weekday !== isoWeekday(today)) throw new BadRequestException('Pelajaran ini tidak dijadwalkan hari ini.');
      if (!inYear) throw new BadRequestException('Hari ini di luar tahun ajaran kelas Anda.');
      const state = lessonState(time, lesson);
      if (state === 'UPCOMING') throw new BadRequestException(`Absen untuk pelajaran ini dibuka ${OPENS_BEFORE_MINUTES} menit sebelum pukul ${lesson.startTime}.`);
      if (state === 'CLOSED') throw new BadRequestException('Pelajaran ini sudah selesai. Minta guru pengajar mengisi absensi Anda.');
      const away = presenceProblem(daily, schoolDay);
      if (away) throw new BadRequestException(away);

      const late = minutesOf(time) > minutesOf(lesson.startTime) + lateAfterMinutes;
      const made = await tx.attendanceMark.createMany({
        data: [{
          schoolId, classId: schoolClass.id, studentId: student.id, subjectId: lesson.subjectId, date: today,
          status: late ? 'LATE' : 'PRESENT', recordedByUserId: auth.userId, source: 'SELF', arrivedAt: new Date(),
        }],
        // One mark per student, subject and day: a second check-in, or the teacher's earlier tick, stays as it is.
        skipDuplicates: true,
      });
      const mark = await tx.attendanceMark.findFirstOrThrow({
        where: { schoolId, studentId: student.id, date: today, subjectId: lesson.subjectId },
        select: { status: true, source: true },
      });
      if (made.count) await audit(tx, { ...actor(auth), action: 'attendance.check_in', targetType: 'lesson', targetId: lesson.id });
      return { recorded: made.count === 1, status: mark.status, source: mark.source };
    });
  }
}
