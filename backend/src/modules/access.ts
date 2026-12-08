// Cards and face terminals, as far as this version goes: a device sends taps, a tap becomes a daily attendance mark
// (arriving or going home) for a student or a check-in/out for a teacher. No real reader or face terminal has been
// chosen (open decisions 8 and 15), so devices are simulated by default and a face "match" is only an opaque
// reference, never an image or a template.
import { createHash, randomBytes } from 'node:crypto';
import type { Tx } from '../database/db.js';
import type { AttendanceSource, AttendanceStatus, DeviceKind, TapDirection, TapResult } from '../generated/prisma/client.js';
import { isSchoolDay, localDay, localTime, minutesOf } from '../common/school-time.js';
import { queueGuardianMessages } from './guardian-messages.js';

/** The same card tapped twice within this time counts once. */
export const DEBOUNCE_MS = 60_000;
const TOKEN_SHAPE = /^dv1\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.[A-Za-z0-9_-]{20,}$/;

export const hashDeviceToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** The school is part of the token, so the device can be found without a session. The secret part still has to match. */
export const newDeviceToken = (schoolId: string) => `dv1.${schoolId}.${randomBytes(24).toString('base64url')}`;
export const schoolOfToken = (token: string) => TOKEN_SHAPE.exec(token)?.[1] ?? null;

/** Card numbers are compared as upper-case hexadecimal; face references are kept as they are. */
export const normalizeIdentifier = (kind: 'RFID_CARD' | 'FACE_REF', value: string) => (kind === 'RFID_CARD' ? value.trim().toUpperCase() : value.trim());
export const credentialKindOf = (device: DeviceKind) => (device === 'RFID_READER' ? ('RFID_CARD' as const) : ('FACE_REF' as const));
export const sourceOf = (device: DeviceKind): AttendanceSource => (device === 'RFID_READER' ? 'RFID' : 'FACE');

export interface Device {
  id: string;
  kind: DeviceKind;
  simulated: boolean;
  createdByUserId: string;
}

export interface TapInput {
  eventKey: string;
  identifier: string;
  occurredAt?: Date;
  direction?: TapDirection;
}

export interface TapSettings {
  attendanceStart: string | null;
  lateAfterMinutes: number;
  departureStart: string | null;
  dismissalTime: string | null;
  schoolDays: number[];
}

/** What the screen at the gate shows. Only what may be seen by whoever stands there: no student number, no phone. */
export interface TapDisplay {
  name: string;
  className: string | null;
  majorName: string | null;
  /** School-local date (YYYY-MM-DD) and clock (HH:MM) of the tap. */
  date: string;
  time: string;
  /** School-local HH:MM of the day's arrival and departure, when known. */
  arrivedAt: string | null;
  departedAt: string | null;
}

export interface TapOutcome {
  eventKey: string;
  result: TapResult;
  direction: TapDirection;
  effect: string | null;
  occurredAt: Date;
  holder: { type: 'STUDENT' | 'TEACHER'; name: string } | null;
  /** Set for accepted and repeated taps only; a blocked or unknown card shows no one's details. */
  display: TapDisplay | null;
  /** True when this key had been seen before and nothing was done again. */
  replay: boolean;
}

interface Holder {
  studentId: string | null;
  teacherId: string | null;
}

const minutesAt = (moment: Date, timezone: string) => minutesOf(localTime(moment, timezone));

/** LATE once the day has started and the grace period is over; PRESENT otherwise, and always when no start time is set. */
export function arrivalStatus(settings: Pick<TapSettings, 'attendanceStart' | 'lateAfterMinutes'> | null, moment: Date, timezone: string): AttendanceStatus {
  if (!settings?.attendanceStart) return 'PRESENT';
  return minutesAt(moment, timezone) > minutesOf(settings.attendanceStart) + settings.lateAfterMinutes ? 'LATE' : 'PRESENT';
}

/**
 * Which way a tap goes when the reader does not say. With a time from which taps mean going home, the clock decides,
 * so a second tap in the morning stays an arrival. Without one, the first tap of the day is "in" and later ones "out".
 */
export function tapDirection(settings: Pick<TapSettings, 'departureStart'> | null, occurredAt: Date, previous: Date | null, timezone: string): TapDirection {
  if (settings?.departureStart) return minutesAt(occurredAt, timezone) >= minutesOf(settings.departureStart) ? 'OUT' : 'IN';
  return previous && localDay(previous, timezone) === localDay(occurredAt, timezone) ? 'OUT' : 'IN';
}

const tapSettings = (tx: Tx, schoolId: string): Promise<TapSettings | null> =>
  tx.schoolSetting.findUnique({
    where: { schoolId },
    select: { attendanceStart: true, lateAfterMinutes: true, departureStart: true, dismissalTime: true, schoolDays: true },
  });

async function present(tx: Tx, schoolId: string, device: Device, input: TapInput, now: Date) {
  const occurredAt = input.occurredAt ?? now;
  const kind = credentialKindOf(device.kind);
  const identifier = normalizeIdentifier(kind, input.identifier);
  const credential = await tx.accessCredential.findUnique({
    where: { schoolId_kind_identifier: { schoolId, kind, identifier } },
    select: {
      id: true,
      status: true,
      consentRecordedAt: true,
      studentId: true,
      teacherId: true,
      student: { select: { fullName: true } },
      teacher: { select: { fullName: true } },
    },
  });
  const holder = credential
    ? credential.student
      ? { type: 'STUDENT' as const, name: credential.student.fullName }
      : { type: 'TEACHER' as const, name: credential.teacher!.fullName }
    : null;
  return { occurredAt, identifier, credential, holder };
}

/** The holder's name and class with the day's arrival and departure, as the gate screen shows them. */
async function displayOf(tx: Tx, schoolId: string, holder: Holder, occurredAt: Date, timezone: string): Promise<TapDisplay | null> {
  const date = localDay(occurredAt, timezone);
  const clock = (moment: Date | null | undefined) => (moment ? localTime(moment, timezone) : null);
  const base = { date, time: localTime(occurredAt, timezone) };
  if (holder.studentId) {
    const student = await tx.student.findFirst({
      where: { schoolId, id: holder.studentId },
      select: {
        fullName: true,
        classes: { where: { endDate: null }, take: 1, select: { schoolClass: { select: { name: true, major: { select: { name: true } } } } } },
      },
    });
    if (!student) return null;
    const mark = await tx.attendanceMark.findFirst({
      where: { schoolId, studentId: holder.studentId, date: new Date(date), subjectId: null },
      select: { arrivedAt: true, departedAt: true },
    });
    const schoolClass = student.classes[0]?.schoolClass;
    return {
      ...base,
      name: student.fullName,
      className: schoolClass?.name ?? null,
      majorName: schoolClass?.major?.name ?? null,
      arrivedAt: clock(mark?.arrivedAt),
      departedAt: clock(mark?.departedAt),
    };
  }
  if (holder.teacherId) {
    const teacher = await tx.teacher.findFirst({ where: { schoolId, id: holder.teacherId }, select: { fullName: true } });
    if (!teacher) return null;
    const day = await tx.teacherAttendance.findUnique({
      where: { schoolId_teacherId_date: { schoolId, teacherId: holder.teacherId, date: new Date(date) } },
      select: { checkInAt: true, checkOutAt: true },
    });
    return { ...base, name: teacher.fullName, className: null, majorName: null, arrivedAt: clock(day?.checkInAt), departedAt: clock(day?.checkOutAt) };
  }
  return null;
}

const shown = (result: TapResult) => result === 'ACCEPTED' || result === 'DUPLICATE';

/**
 * Handles one tap. A key that was already seen answers with what happened the first time. Results that are not
 * ACCEPTED are kept too: a log that only holds successes cannot show someone trying unknown cards.
 */
export async function processTap(tx: Tx, schoolId: string, device: Device, input: TapInput, timezone: string): Promise<TapOutcome> {
  const seen = await tx.accessEvent.findUnique({
    where: { schoolId_deviceId_eventKey: { schoolId, deviceId: device.id, eventKey: input.eventKey } },
    select: {
      result: true, direction: true, effect: true, occurredAt: true, studentId: true, teacherId: true,
      student: { select: { fullName: true } },
      teacher: { select: { fullName: true } },
    },
  });
  if (seen) {
    const holder = seen.student ? { type: 'STUDENT' as const, name: seen.student.fullName } : seen.teacher ? { type: 'TEACHER' as const, name: seen.teacher.fullName } : null;
    const display = shown(seen.result) ? await displayOf(tx, schoolId, seen, seen.occurredAt, timezone) : null;
    return { eventKey: input.eventKey, result: seen.result, direction: seen.direction, effect: seen.effect, occurredAt: seen.occurredAt, holder, display, replay: true };
  }

  const now = new Date();
  const { occurredAt, identifier, credential, holder } = await present(tx, schoolId, device, input, now);
  let result: TapResult = 'ACCEPTED';
  if (!credential) result = 'UNKNOWN_CREDENTIAL';
  else if (credential.status === 'BLOCKED') result = 'BLOCKED_CREDENTIAL';
  else if (device.kind === 'FACE_TERMINAL' && !credential.consentRecordedAt) result = 'NO_CONSENT';

  let direction: TapDirection = input.direction ?? 'IN';
  let effect: string | null = null;

  if (result === 'ACCEPTED' && credential) {
    const previous = await tx.accessEvent.findFirst({
      where: { schoolId, credentialId: credential.id, result: 'ACCEPTED', occurredAt: { lte: occurredAt } },
      orderBy: { occurredAt: 'desc' },
      select: { occurredAt: true },
    });
    if (previous && occurredAt.getTime() - previous.occurredAt.getTime() < DEBOUNCE_MS) {
      result = 'DUPLICATE';
    } else {
      const settings = await tapSettings(tx, schoolId);
      if (!input.direction) direction = tapDirection(settings, occurredAt, previous?.occurredAt ?? null, timezone);
      effect = await apply(tx, schoolId, device, credential, direction, occurredAt, timezone, settings);
    }
  }

  const created = await tx.accessEvent.createMany({
    data: [
      {
        schoolId,
        deviceId: device.id,
        eventKey: input.eventKey,
        identifier,
        credentialId: credential?.id,
        studentId: credential?.studentId,
        teacherId: credential?.teacherId,
        direction,
        occurredAt,
        result,
        effect,
        simulated: device.simulated,
      },
    ],
    skipDuplicates: true,
  });
  // Another request with the same key got in first; its answer is the one that counts.
  if (created.count === 0) return processTap(tx, schoolId, device, input, timezone);
  const display = credential && shown(result) ? await displayOf(tx, schoolId, credential, occurredAt, timezone) : null;
  return { eventKey: input.eventKey, result, direction, effect, occurredAt, holder, display, replay: false };
}

/** What an accepted tap changes. A teacher's own roll call is never overwritten by a tap. */
async function apply(
  tx: Tx,
  schoolId: string,
  device: Device,
  holder: Holder,
  direction: TapDirection,
  occurredAt: Date,
  timezone: string,
  settings: TapSettings | null,
): Promise<string> {
  const date = new Date(localDay(occurredAt, timezone));
  const source = sourceOf(device.kind);

  if (holder.teacherId) {
    const existing = await tx.teacherAttendance.findUnique({ where: { schoolId_teacherId_date: { schoolId, teacherId: holder.teacherId, date } } });
    if (direction === 'OUT') {
      if (existing) {
        await tx.teacherAttendance.update({ where: { id: existing.id }, data: { checkOutAt: occurredAt } });
        return 'STAFF_CHECK_OUT';
      }
      await tx.teacherAttendance.createMany({
        data: [{ schoolId, teacherId: holder.teacherId, date, status: 'PRESENT', checkOutAt: occurredAt, source, deviceId: device.id, recordedByUserId: device.createdByUserId }],
        skipDuplicates: true,
      });
      return 'STAFF_CHECK_OUT_ONLY';
    }
    if (existing) {
      if (!existing.checkInAt) await tx.teacherAttendance.update({ where: { id: existing.id }, data: { checkInAt: occurredAt } });
      return 'STAFF_KEPT';
    }
    const status = arrivalStatus(settings, occurredAt, timezone);
    await tx.teacherAttendance.createMany({
      data: [{ schoolId, teacherId: holder.teacherId, date, status, checkInAt: occurredAt, source, deviceId: device.id, recordedByUserId: device.createdByUserId }],
      skipDuplicates: true,
    });
    return `STAFF_${status}`;
  }

  if (!holder.studentId) return 'NO_HOLDER';
  if (direction === 'OUT') return leave(tx, schoolId, device, holder.studentId, date, occurredAt, timezone, settings);
  // Days the school chose as off record no arrival. Old log rows may still say WEEKEND, the name this had before.
  if (!isSchoolDay(settings?.schoolDays, date)) return 'NOT_SCHOOL_DAY';
  const enrolment = await tx.classStudent.findFirst({
    where: { schoolId, studentId: holder.studentId, endDate: null },
    select: { classId: true, schoolClass: { select: { academicYear: { select: { startDate: true, endDate: true } } } } },
  });
  if (!enrolment) return 'NO_CLASS';
  const year = enrolment.schoolClass.academicYear;
  if (date < year.startDate || date > year.endDate) return 'OUT_OF_YEAR';

  const mark = await tx.attendanceMark.findFirst({ where: { schoolId, studentId: holder.studentId, date, subjectId: null }, select: { source: true } });
  if (mark) return mark.source === 'MANUAL' ? 'KEPT_MANUAL' : 'ALREADY_MARKED';
  const status = arrivalStatus(settings, occurredAt, timezone);
  const made = await tx.attendanceMark.createMany({
    data: [
      { schoolId, classId: enrolment.classId, studentId: holder.studentId, date, status, recordedByUserId: device.createdByUserId, source, deviceId: device.id, arrivedAt: occurredAt },
    ],
    skipDuplicates: true,
  });
  if (made.count !== 1) return 'ALREADY_MARKED';
  await queueGuardianMessages(tx, { schoolId, studentId: holder.studentId, kind: status === 'LATE' ? 'LATE' : 'ARRIVAL', moment: occurredAt, timezone });
  return status;
}

/**
 * Going home is written on the day's mark, once. A day without an arrival (no mark, or a mark saying the student was
 * away) has nothing to close: the tap is kept in the log and shown to the administrator instead.
 */
async function leave(
  tx: Tx,
  schoolId: string,
  device: Device,
  studentId: string,
  date: Date,
  occurredAt: Date,
  timezone: string,
  settings: TapSettings | null,
): Promise<string> {
  const mark = await tx.attendanceMark.findFirst({
    where: { schoolId, studentId, date, subjectId: null },
    select: { id: true, status: true, arrivedAt: true, departedAt: true },
  });
  const arrived = mark && (mark.status === 'PRESENT' || mark.status === 'LATE') && !(mark.arrivedAt && occurredAt < mark.arrivedAt);
  if (!mark || !arrived) return 'LEFT_NO_ARRIVAL';
  if (mark.departedAt) return 'ALREADY_LEFT';
  const done = await tx.attendanceMark.updateMany({
    where: { schoolId, id: mark.id, departedAt: null },
    data: { departedAt: occurredAt, departureDeviceId: device.id },
  });
  if (done.count !== 1) return 'ALREADY_LEFT';
  await queueGuardianMessages(tx, { schoolId, studentId, kind: 'DEPARTURE', moment: occurredAt, timezone });
  return settings?.dismissalTime && minutesAt(occurredAt, timezone) < minutesOf(settings.dismissalTime) ? 'LEFT_EARLY' : 'LEFT';
}
