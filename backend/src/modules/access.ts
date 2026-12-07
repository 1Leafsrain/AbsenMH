// Cards and face terminals, as far as this version goes: a device sends taps, a tap becomes a daily attendance mark
// for a student or a check-in for a teacher. No real reader or face terminal has been chosen (open decisions 8 and
// 15), so devices are simulated by default and a face "match" is only an opaque reference, never an image or a template.
import { createHash, randomBytes } from 'node:crypto';
import type { Tx } from '../database/db.js';
import type { AttendanceSource, AttendanceStatus, DeviceKind, TapDirection, TapResult } from '../generated/prisma/client.js';
import { localDay } from '../common/school-time.js';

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

export interface TapOutcome {
  eventKey: string;
  result: TapResult;
  direction: TapDirection;
  effect: string | null;
  occurredAt: Date;
  holder: { type: 'STUDENT' | 'TEACHER'; name: string } | null;
  /** True when this key had been seen before and nothing was done again. */
  replay: boolean;
}

function minutesOfDay(moment: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(moment);
  const [hours, minutes] = parts.split(':').map(Number);
  return hours * 60 + minutes;
}

/** LATE once the day has started and the grace period is over; PRESENT otherwise, and always when no start time is set. */
export function arrivalStatus(settings: { attendanceStart: string | null; lateAfterMinutes: number } | null, moment: Date, timezone: string): AttendanceStatus {
  if (!settings?.attendanceStart) return 'PRESENT';
  const [hours, minutes] = settings.attendanceStart.split(':').map(Number);
  return minutesOfDay(moment, timezone) > hours * 60 + minutes + settings.lateAfterMinutes ? 'LATE' : 'PRESENT';
}

async function present(tx: Tx, schoolId: string, device: Device, input: TapInput, now: Date, timezone: string) {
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
  return { occurredAt, identifier, credential, holder, timezone };
}

/**
 * Handles one tap. A key that was already seen answers with what happened the first time. Results that are not
 * ACCEPTED are kept too: a log that only holds successes cannot show someone trying unknown cards.
 */
export async function processTap(tx: Tx, schoolId: string, device: Device, input: TapInput, timezone: string): Promise<TapOutcome> {
  const seen = await tx.accessEvent.findUnique({
    where: { schoolId_deviceId_eventKey: { schoolId, deviceId: device.id, eventKey: input.eventKey } },
    select: { result: true, direction: true, effect: true, occurredAt: true, student: { select: { fullName: true } }, teacher: { select: { fullName: true } } },
  });
  if (seen) {
    const holder = seen.student ? { type: 'STUDENT' as const, name: seen.student.fullName } : seen.teacher ? { type: 'TEACHER' as const, name: seen.teacher.fullName } : null;
    return { eventKey: input.eventKey, result: seen.result, direction: seen.direction, effect: seen.effect, occurredAt: seen.occurredAt, holder, replay: true };
  }

  const now = new Date();
  const { occurredAt, identifier, credential, holder } = await present(tx, schoolId, device, input, now, timezone);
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
      // Without a direction from the device, the first tap of the school day is "in" and the next ones "out".
      if (!input.direction) direction = previous && localDay(previous.occurredAt, timezone) === localDay(occurredAt, timezone) ? 'OUT' : 'IN';
      effect = await apply(tx, schoolId, device, credential, direction, occurredAt, timezone);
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
  return { eventKey: input.eventKey, result, direction, effect, occurredAt, holder, replay: false };
}

interface Holder {
  studentId: string | null;
  teacherId: string | null;
}

/** What an accepted tap changes. A teacher's own roll call is never overwritten by a tap. */
async function apply(tx: Tx, schoolId: string, device: Device, holder: Holder, direction: TapDirection, occurredAt: Date, timezone: string): Promise<string> {
  const settings = await tx.schoolSetting.findUnique({ where: { schoolId }, select: { attendanceStart: true, lateAfterMinutes: true } });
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
  if (direction === 'OUT') return 'LEFT';
  const weekday = date.getUTCDay();
  if (weekday === 0 || weekday === 6) return 'WEEKEND';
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
  return made.count === 1 ? status : 'ALREADY_MARKED';
}
