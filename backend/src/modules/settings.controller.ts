// Per-school settings for grading, online admission and payment instructions.
import { Body, Controller, Get, Put } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { text } from '../common/schemas.js';
import { DEFAULT_SCHOOL_DAYS } from '../common/school-time.js';
import { Db } from '../database/db.js';
import type { Prisma } from '../generated/prisma/client.js';
import { gradingRules } from './grading.js';
import { ADMIN, EVERYONE } from './scopes.js';

const percent = z.number().int().min(0).max(100);
const gradingSchema = z
  .strictObject({
    weightAssignment: percent.optional(),
    weightDaily: percent.optional(),
    weightMidterm: percent.optional(),
    weightFinal: percent.optional(),
    passingScore: percent.optional(),
    reportSigner: text(120).optional(),
  })
  .refine(
    (value) => {
      const weights = [value.weightAssignment, value.weightDaily, value.weightMidterm, value.weightFinal];
      if (weights.every((weight) => weight === undefined)) return true;
      return weights.every((weight) => weight !== undefined) && weights.reduce((sum, weight) => sum! + weight!, 0) === 100;
    },
    { message: 'Isi keempat bobot (tugas, harian, UTS, UAS) dengan jumlah 100, atau kosongkan semuanya.' },
  );
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Jam harus berformat JJ:MM.');
const attendanceSchema = z
  .strictObject({
    attendanceStart: clock.optional(),
    lateAfterMinutes: z.number().int().min(0).max(240),
    departureStart: clock.optional(),
    dismissalTime: clock.optional(),
  })
  // HH:MM strings compare in clock order.
  .refine((value) => !value.attendanceStart || !value.departureStart || value.departureStart > value.attendanceStart, {
    path: ['departureStart'],
    message: 'Absen pulang harus dibuka setelah jam masuk.',
  })
  .refine((value) => !value.attendanceStart || !value.dismissalTime || value.dismissalTime > value.attendanceStart, {
    path: ['dismissalTime'],
    message: 'Jam pulang harus setelah jam masuk.',
  })
  // Otherwise a tap between the dismissal time and the opening of departures would count as arriving.
  .refine((value) => !value.departureStart || !value.dismissalTime || value.departureStart <= value.dismissalTime, {
    path: ['departureStart'],
    message: 'Absen pulang harus sudah dibuka paling lambat pada jam pulang.',
  });
const checkInSchema = z.strictObject({ studentCheckIn: z.boolean() });
const schoolDaysSchema = z.strictObject({
  schoolDays: z
    .array(z.number().int().min(1).max(7))
    .min(1, 'Pilih paling sedikit satu hari sekolah.')
    .refine((days) => new Set(days).size === days.length, 'Hari sekolah tidak boleh dipilih dua kali.'),
});
const admissionSchema = z.strictObject({ ppdbOpen: z.boolean(), ppdbNote: text(1000).optional() });
const paymentSchema = z.strictObject({ paymentInfo: text(1000).optional() });

@Controller('settings')
export class SettingsController {
  constructor(private readonly db: Db) {}

  @Roles(...EVERYONE)
  @Get('grading')
  grading(@Auth() auth: AuthContext) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const { weights, passingScore, reportSigner } = await gradingRules(tx, scope.schoolId);
      return {
        weightAssignment: weights?.ASSIGNMENT ?? null,
        weightDaily: weights?.DAILY ?? null,
        weightMidterm: weights?.MIDTERM ?? null,
        weightFinal: weights?.FINAL ?? null,
        passingScore,
        reportSigner,
      };
    });
  }

  @Roles(...ADMIN)
  @Put('grading')
  saveGrading(@Auth() auth: AuthContext, @Body({ schema: gradingSchema }) body: z.infer<typeof gradingSchema>) {
    return this.save(auth, 'settings.grading', {
      weightAssignment: body.weightAssignment ?? null,
      weightDaily: body.weightDaily ?? null,
      weightMidterm: body.weightMidterm ?? null,
      weightFinal: body.weightFinal ?? null,
      passingScore: body.passingScore ?? null,
      reportSigner: body.reportSigner ?? null,
    });
  }

  /**
   * When the school day starts (a tap after it plus the grace period is late), from when a tap means going home, and
   * when the day ends (going home before it is early). Each may be empty.
   */
  @Roles(...ADMIN)
  @Get('attendance')
  attendance(@Auth() auth: AuthContext) {
    const { schoolId } = tenant(auth);
    return this.db.run(tenant(auth), async (tx) => {
      const settings = await tx.schoolSetting.findUnique({
        where: { schoolId },
        select: { attendanceStart: true, lateAfterMinutes: true, departureStart: true, dismissalTime: true },
      });
      return {
        attendanceStart: settings?.attendanceStart ?? null,
        lateAfterMinutes: settings?.lateAfterMinutes ?? 15,
        departureStart: settings?.departureStart ?? null,
        dismissalTime: settings?.dismissalTime ?? null,
      };
    });
  }

  @Roles(...ADMIN)
  @Put('attendance')
  saveAttendance(@Auth() auth: AuthContext, @Body({ schema: attendanceSchema }) body: z.infer<typeof attendanceSchema>) {
    return this.save(auth, 'settings.attendance', {
      attendanceStart: body.attendanceStart ?? null,
      lateAfterMinutes: body.lateAfterMinutes,
      departureStart: body.departureStart ?? null,
      dismissalTime: body.dismissalTime ?? null,
    });
  }

  /** Whether students may mark themselves present for the lesson that is running. */
  @Roles(...ADMIN)
  @Get('check-in')
  checkIn(@Auth() auth: AuthContext) {
    const { schoolId } = tenant(auth);
    return this.db.run(tenant(auth), async (tx) => {
      const settings = await tx.schoolSetting.findUnique({ where: { schoolId }, select: { studentCheckIn: true } });
      return { studentCheckIn: settings?.studentCheckIn ?? false };
    });
  }

  @Roles(...ADMIN)
  @Put('check-in')
  saveCheckIn(@Auth() auth: AuthContext, @Body({ schema: checkInSchema }) body: z.infer<typeof checkInSchema>) {
    return this.save(auth, 'settings.check_in', { studentCheckIn: body.studentCheckIn });
  }

  /** The days of the week with school (1 = Monday ... 7 = Sunday). Not sensitive: everyone in the school may read it. */
  @Roles(...EVERYONE)
  @Get('school-days')
  schoolDays(@Auth() auth: AuthContext) {
    const { schoolId } = tenant(auth);
    return this.db.run(tenant(auth), async (tx) => {
      const settings = await tx.schoolSetting.findUnique({ where: { schoolId }, select: { schoolDays: true } });
      return { schoolDays: settings?.schoolDays ?? DEFAULT_SCHOOL_DAYS };
    });
  }

  /** For now the administrator chooses; later the curriculum or student affairs staff will. */
  @Roles(...ADMIN)
  @Put('school-days')
  saveSchoolDays(@Auth() auth: AuthContext, @Body({ schema: schoolDaysSchema }) body: z.infer<typeof schoolDaysSchema>) {
    return this.save(auth, 'settings.school_days', { schoolDays: [...body.schoolDays].sort((a, b) => a - b) });
  }

  @Roles(...ADMIN)
  @Get('admission')
  admission(@Auth() auth: AuthContext) {
    const { schoolId } = tenant(auth);
    return this.db.run(tenant(auth), async (tx) => {
      const school = await tx.school.findUniqueOrThrow({ where: { id: schoolId }, select: { code: true } });
      const settings = await tx.schoolSetting.findUnique({ where: { schoolId }, select: { ppdbOpen: true, ppdbNote: true } });
      return { code: school.code, ppdbOpen: settings?.ppdbOpen ?? false, ppdbNote: settings?.ppdbNote ?? null };
    });
  }

  @Roles(...ADMIN)
  @Put('admission')
  saveAdmission(@Auth() auth: AuthContext, @Body({ schema: admissionSchema }) body: z.infer<typeof admissionSchema>) {
    return this.save(auth, 'settings.admission', { ppdbOpen: body.ppdbOpen, ppdbNote: body.ppdbNote ?? null });
  }

  /** Shown to families next to their bills, e.g. where to transfer. */
  @Roles('SCHOOL_ADMIN', 'STUDENT', 'GUARDIAN')
  @Get('payment')
  payment(@Auth() auth: AuthContext) {
    const { schoolId } = tenant(auth);
    return this.db.run(tenant(auth), async (tx) => {
      const settings = await tx.schoolSetting.findUnique({ where: { schoolId }, select: { paymentInfo: true } });
      return { paymentInfo: settings?.paymentInfo ?? null };
    });
  }

  @Roles(...ADMIN)
  @Put('payment')
  savePayment(@Auth() auth: AuthContext, @Body({ schema: paymentSchema }) body: z.infer<typeof paymentSchema>) {
    return this.save(auth, 'settings.payment', { paymentInfo: body.paymentInfo ?? null });
  }

  private save(auth: AuthContext, action: string, data: Omit<Prisma.SchoolSettingUncheckedCreateInput, 'schoolId'>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      await tx.schoolSetting.upsert({ where: { schoolId: scope.schoolId }, create: { schoolId: scope.schoolId, ...data }, update: data });
      await audit(tx, { ...actor(auth), action, targetType: 'school', targetId: scope.schoolId });
      return data;
    });
  }
}
