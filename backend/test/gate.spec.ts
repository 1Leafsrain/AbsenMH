// The gate: arriving and going home by card, what the screen at the gate shows, the administrator's live screen and
// the outbox of messages to guardians. Two schools, GA and GB, so every new read is also tried across schools.
// Taps carry their own time on the last weekday before today, so the outcome does not depend on when the tests run.
import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { instantAt } from '../src/common/school-time.js';
import { configureApp } from '../src/configure-app.js';
import { Db } from '../src/database/db.js';
import { dispatchPending, MAX_ATTEMPTS, SimulatedWhatsAppSender, type WhatsAppSender } from '../src/modules/guardian-messages.js';
import { seedSchool } from '../src/seed-data.js';

const ORIGIN = 'http://localhost:3000';
const ZONE = 'Asia/Jakarta';
const password = `Test-${randomBytes(12).toString('base64url')}`;
type School = NonNullable<Awaited<ReturnType<typeof seedSchool>>>;

let app: NestExpressApplication;
let db: Db;
let a: School;
let b: School;
let token: string;
const cookies: Record<string, string> = {};

const server = () => app.getHttpServer();
const get = (who: string, url: string) => request(server()).get(`/v1${url}`).set('Cookie', cookies[who]);
const put = (who: string, url: string, body: object) => request(server()).put(`/v1${url}`).set('Origin', ORIGIN).set('Cookie', cookies[who]).send(body);
const post = (who: string, url: string, body: object) => request(server()).post(`/v1${url}`).set('Origin', ORIGIN).set('Cookie', cookies[who]).send(body);
const status = async (call: request.Test) => (await call).status;
async function data(call: request.Test) {
  const response = await call;
  expect([response.status, response.body.error?.message]).toEqual([200, undefined]);
  return response.body.data;
}

const schoolDay = (offset = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date(Date.now() + offset * 86_400_000));
function weekdayBeforeToday() {
  for (let back = 1; ; back += 1) {
    const candidate = schoolDay(-back);
    if (![0, 6].includes(new Date(candidate).getUTCDay())) return candidate;
  }
}
const DAY = weekdayBeforeToday();
const at = (clock: string) => instantAt(DAY, clock, ZONE).toISOString();

let keyCount = 0;
/** A reader's tap: no cookie, no Origin, only the device token. Without a clock time it happens now. */
async function tap(identifier: string, clock?: string, eventKey = `gate-${(keyCount += 1)}`) {
  const response = await request(server())
    .post('/v1/devices/events')
    .set('X-Device-Token', token)
    .send({ events: [{ eventKey, identifier, ...(clock ? { occurredAt: at(clock) } : {}) }] });
  expect([response.status, response.body.error?.message]).toEqual([200, undefined]);
  return response.body.data.results[0];
}

const gita = () => a.students[0];
const hadi = () => a.students[1];
const intan = () => a.students[2];

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  db = app.get(Db);
  a = (await seedSchool(db, { code: 'GA', name: 'Sekolah GA', domain: 'ga.test', password, students: ['Gita', 'Hadi', 'Intan', 'Joko'] }))!;
  b = (await seedSchool(db, { code: 'GB', name: 'Sekolah GB', domain: 'gb.test', password, students: ['Kiki', 'Lala'] }))!;
  for (const school of [a, b]) {
    await db.run({ schoolId: school.schoolId }, async (tx) => {
      await tx.academicYear.updateMany({ where: { schoolId: school.schoolId }, data: { startDate: new Date(schoolDay(-100)), endDate: new Date(schoolDay(100)) } });
      await tx.classStudent.updateMany({ where: { schoolId: school.schoolId }, data: { startDate: new Date(schoolDay(-60)) } });
    });
  }
  // Gita's class has a major; Intan has a guardian without a phone number.
  await db.run({ schoolId: a.schoolId }, async (tx) => {
    const major = await tx.major.create({ data: { schoolId: a.schoolId, code: 'IPA', name: 'IPA' } });
    await tx.schoolClass.update({ where: { id: a.homeroom.id }, data: { majorId: major.id } });
    const mother = await tx.guardian.create({ data: { schoolId: a.schoolId, fullName: 'Ibu Intan' } });
    await tx.studentGuardian.create({ data: { schoolId: a.schoolId, studentId: intan().id, guardianId: mother.id, relationship: 'MOTHER', isPrimary: true } });
  });
  for (const [who, email] of Object.entries({ admin: 'admin@ga.test', teacher: 'guru@ga.test', student: 'siswa@ga.test', guardian: 'ortu@ga.test', adminB: 'admin@gb.test' })) {
    const response = await request(server()).post('/v1/auth/login').set('Origin', ORIGIN).send({ email, password });
    expect([email, response.status]).toEqual([email, 200]);
    cookies[who] = (response.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
  }
  expect(await status(put('admin', '/settings/attendance', { attendanceStart: '07:00', lateAfterMinutes: 15, departureStart: '12:00', dismissalTime: '14:00' }))).toBe(200);
  const reader = await post('admin', '/devices', { name: 'Gerbang Depan', kind: 'RFID_READER', location: 'Gerbang utama', simulated: false });
  expect(reader.status).toBe(201);
  token = reader.body.data.token;
  for (const [identifier, holder] of [
    ['A0A0A001', { studentId: gita().id }],
    ['A0A0A002', { studentId: hadi().id }],
    ['A0A0A003', { studentId: intan().id }],
    ['A0A0A0F1', { teacherId: a.teacher.id }],
  ] as const) {
    expect(await status(post('admin', '/credentials', { kind: 'RFID_CARD', identifier, ...holder }))).toBe(201);
  }
});

afterAll(async () => {
  await app?.close();
});

describe('attendance times', () => {
  it('keeps going home after the start of the day, and only an administrator sets them', async () => {
    expect(await data(get('admin', '/settings/attendance'))).toEqual({ attendanceStart: '07:00', lateAfterMinutes: 15, departureStart: '12:00', dismissalTime: '14:00' });
    expect(await status(put('admin', '/settings/attendance', { attendanceStart: '07:00', lateAfterMinutes: 15, departureStart: '06:00' }))).toBe(400);
    expect(await status(put('admin', '/settings/attendance', { attendanceStart: '07:00', lateAfterMinutes: 15, dismissalTime: '24:00' }))).toBe(400);
    expect(await status(put('admin', '/settings/attendance', { attendanceStart: '07:00', lateAfterMinutes: 15, departureStart: '15:00', dismissalTime: '14:00' }))).toBe(400);
    expect(await status(put('teacher', '/settings/attendance', { attendanceStart: '07:00', lateAfterMinutes: 15 }))).toBe(403);
  });
});

describe('the screen at the gate', () => {
  it('shows who tapped in with class and major, and no student number or phone', async () => {
    const first = await tap('a0a0a001', '06:50', 'gate-first');
    expect(first).toMatchObject({
      result: 'ACCEPTED',
      direction: 'IN',
      effect: 'PRESENT',
      display: { name: 'Gita', className: '10-A', majorName: 'IPA', date: DAY, time: '06:50', arrivedAt: '06:50', departedAt: null },
    });
    expect(JSON.stringify(first.display)).not.toMatch(/S-001|0800/);
    expect(await tap('EEEE0001', '06:51')).toMatchObject({ result: 'UNKNOWN_CREDENTIAL', display: null });
  });

  it('checks in with the device token alone, which keeps a quiet gate online', async () => {
    const beat = (value?: string) => {
      const call = request(server()).post('/v1/devices/heartbeat');
      return value ? call.set('X-Device-Token', value) : call;
    };
    const gate = () => db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceDevice.findFirstOrThrow({ where: { name: 'Gerbang Depan' } }));
    await db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceDevice.updateMany({ where: { name: 'Gerbang Depan' }, data: { lastSeenAt: null } }));
    const response = await beat(token);
    expect([response.status, response.body.error?.message]).toEqual([200, undefined]);
    expect(response.body.data).toEqual({ device: { name: 'Gerbang Depan', location: 'Gerbang utama' }, school: { name: 'Sekolah GA' }, timezone: ZONE, serverTime: expect.any(String) });
    expect(Math.abs(Date.parse(response.body.data.serverTime) - Date.now())).toBeLessThan(60_000);
    expect((await gate()).lastSeenAt).toEqual(expect.any(Date));

    // Without a token it is no device's request; a wrong token, another school's id or a revoked device is refused.
    expect((await beat()).status).toBe(403);
    expect((await beat(`${token}x`)).status).toBe(401);
    expect((await beat(token.replace(a.schoolId, b.schoolId))).status).toBe(401);
    const spare = await post('admin', '/devices', { name: 'Gerbang Samping', kind: 'RFID_READER', simulated: false });
    expect(await status(post('admin', `/devices/${spare.body.data.id}/revoke`, {}))).toBe(200);
    expect((await beat(spare.body.data.token)).status).toBe(401);
  });

  it('replaces a lost token: the old one stops at once, the new one works, and only the hash is kept', async () => {
    const beat = (value: string) => request(server()).post('/v1/devices/heartbeat').set('X-Device-Token', value);
    const made = await post('admin', '/devices', { name: 'Gerbang Belakang', kind: 'RFID_READER', simulated: false });
    const old = made.body.data.token as string;
    expect((await beat(old)).status).toBe(200);

    const rotated = await post('admin', `/devices/${made.body.data.id}/token`, {});
    expect([rotated.status, rotated.body.error?.message]).toEqual([200, undefined]);
    const fresh = rotated.body.data.token as string;
    expect(rotated.body.data).toEqual({ id: made.body.data.id, token: expect.stringMatching(new RegExp(`^dv1\\.${a.schoolId}\\.`)) });
    expect(fresh).not.toBe(old);
    expect((await beat(old)).status).toBe(401);
    expect((await beat(fresh)).status).toBe(200);

    const stored = await db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceDevice.findUniqueOrThrow({ where: { id: made.body.data.id } }));
    expect(JSON.stringify(stored)).not.toContain(fresh.split('.')[2]);
    const listed = await get('admin', '/devices');
    expect(JSON.stringify(listed.body.data)).not.toContain(fresh.split('.')[2]);
    const audited = await db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.findMany({ where: { schoolId: a.schoolId, action: 'device.rotate_token', targetId: made.body.data.id } }));
    expect(audited).toHaveLength(1);
    expect(JSON.stringify(audited)).not.toContain(fresh.split('.')[2]);

    // Another school's administrator, and everyone who is not an administrator, cannot; nor can a revoked device get one.
    expect(await status(post('adminB', `/devices/${made.body.data.id}/token`, {}))).toBe(404);
    for (const who of ['teacher', 'student', 'guardian']) expect(await status(post(who, `/devices/${made.body.data.id}/token`, {}))).toBe(403);
    expect((await beat(fresh)).status).toBe(200);
    expect(await status(post('admin', `/devices/${made.body.data.id}/revoke`, {}))).toBe(200);
    expect(await status(post('admin', `/devices/${made.body.data.id}/token`, {}))).toBe(404);
  });

  it('keeps a second tap in the morning as an arrival', async () => {
    expect(await tap('A0A0A001', '07:30')).toMatchObject({ direction: 'IN', effect: 'ALREADY_MARKED', display: { arrivedAt: '06:50', departedAt: null } });
  });

  it('marks lateness, leaving early, and going home only once', async () => {
    expect(await tap('A0A0A003', '07:40')).toMatchObject({ direction: 'IN', effect: 'LATE', display: { name: 'Intan', className: '10-B', majorName: null } });
    expect(await tap('A0A0A003', '13:00')).toMatchObject({ direction: 'OUT', effect: 'LEFT_EARLY', display: { arrivedAt: '07:40', departedAt: '13:00' } });
    expect(await tap('A0A0A003', '14:30')).toMatchObject({ direction: 'OUT', effect: 'ALREADY_LEFT', display: { departedAt: '13:00' } });
    expect(await tap('A0A0A001', '14:30')).toMatchObject({ direction: 'OUT', effect: 'LEFT', display: { departedAt: '14:30' } });
  });

  it('records nothing when someone goes home without having arrived', async () => {
    expect(await tap('A0A0A002', '15:00')).toMatchObject({ direction: 'OUT', effect: 'LEFT_NO_ARRIVAL', display: { name: 'Hadi', arrivedAt: null, departedAt: null } });
    expect(await db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceMark.count({ where: { studentId: hadi().id } }))).toBe(0);
  });

  it('checks a teacher in and out by the same clock rule', async () => {
    expect(await tap('A0A0A0F1', '06:45')).toMatchObject({ direction: 'IN', effect: 'STAFF_PRESENT', display: { name: 'Ibu Guru Contoh', className: null } });
    expect(await tap('A0A0A0F1', '15:10')).toMatchObject({ direction: 'OUT', effect: 'STAFF_CHECK_OUT', display: { arrivedAt: '06:45', departedAt: '15:10' } });
  });

  it('keeps the departure through a correction to present, and drops it for an absence', async () => {
    const mark = (studentId: string) =>
      db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceMark.findFirstOrThrow({ where: { studentId, date: new Date(DAY), subjectId: null } }));
    const roll = (classId: string, studentId: string, state: string, note?: string) =>
      status(put('admin', '/attendance/roll', { classId, date: DAY, entries: [{ studentId, status: state, ...(note ? { note } : {}) }] }));
    expect(await roll(a.homeroom.id, gita().id, 'PRESENT', 'Dicek wali kelas')).toBe(200);
    expect(await mark(gita().id)).toMatchObject({ source: 'MANUAL', arrivedAt: null, departedAt: expect.any(Date) });
    expect(await roll(a.other.id, intan().id, 'SICK')).toBe(200);
    expect(await mark(intan().id)).toMatchObject({ status: 'SICK', departedAt: null, departureDeviceId: null });
  });
});

describe('messages to guardians', () => {
  const messages = () =>
    db.run({ schoolId: a.schoolId }, (tx) => tx.guardianMessage.findMany({ where: { date: new Date(DAY) }, include: { student: { select: { fullName: true } } } }));

  it('writes one message per guardian and event, and none for a resent tap', async () => {
    const rows = await messages();
    expect(rows.map((row) => `${row.student.fullName} ${row.kind} ${row.status}`).sort()).toEqual([
      'Gita ARRIVAL PENDING',
      'Gita DEPARTURE PENDING',
      'Intan DEPARTURE SKIPPED',
      'Intan LATE SKIPPED',
    ]);
    const arrival = rows.find((row) => row.kind === 'ARRIVAL')!;
    expect(arrival.phone).toBe('6280000000000');
    expect(arrival.body).toContain('Gita tercatat tiba di Sekolah GA');
    expect(arrival.body).toContain('pukul 06.50 WIB');
    expect(rows.filter((row) => row.status === 'SKIPPED').every((row) => row.phone === null)).toBe(true);

    expect(await tap('A0A0A001', '06:50', 'gate-first')).toMatchObject({ replay: true, effect: 'PRESENT' });
    expect(await messages()).toHaveLength(rows.length);
  });

  it('shows the queue to an administrator of the same school only', async () => {
    const list = await data(get('admin', `/guardian-messages?date=${DAY}`));
    expect(list).toHaveLength(4);
    expect(list[0]).toMatchObject({ student: { fullName: expect.any(String) }, guardian: { fullName: expect.any(String) } });
    expect(await data(get('admin', `/guardian-messages?date=${DAY}&status=SKIPPED`))).toHaveLength(2);
    expect(await data(get('admin', `/guardian-messages/summary?date=${DAY}`))).toEqual({ date: DAY, pending: 2, sent: 0, failed: 0, skipped: 2 });
    expect(await data(get('adminB', `/guardian-messages?date=${DAY}`))).toEqual([]);
    for (const who of ['teacher', 'student', 'guardian']) expect(await status(get(who, '/guardian-messages'))).toBe(403);
    // Row-Level Security: another school's scope reads none of them, even when it names this school.
    expect(await db.run({ schoolId: b.schoolId }, (tx) => tx.guardianMessage.count({ where: { schoolId: a.schoolId } }))).toBe(0);
  });

  it('sends what is waiting with the placeholder sender, without logging numbers or text', async () => {
    const lines: string[] = [];
    await dispatchPending(db, new SimulatedWhatsAppSender((line) => lines.push(line)));
    const rows = await messages();
    const sent = rows.filter((row) => row.status === 'SENT');
    expect(sent).toHaveLength(2);
    expect(sent.every((row) => row.simulated && row.sentAt && row.attempts === 1)).toBe(true);
    expect(rows.filter((row) => row.status === 'SKIPPED')).toHaveLength(2);
    expect(lines.join('\n')).not.toMatch(/6280000000000|Gita/);
  });

  it('tries a failing message again and gives up after the last attempt', async () => {
    const failing: WhatsAppSender = { simulated: false, send: async () => Promise.reject(new Error('provider down')) };
    const scope = { schoolId: a.schoolId };
    const id = await db.run(scope, async (tx) => {
      const row = await tx.guardianMessage.create({
        data: { schoolId: a.schoolId, studentId: gita().id, guardianId: a.guardian.id, date: new Date(schoolDay(-30)), kind: 'ARRIVAL', phone: '6281234567890', body: 'uji', attempts: MAX_ATTEMPTS - 2 },
      });
      return row.id;
    });
    const one = () => db.run(scope, (tx) => tx.guardianMessage.findUniqueOrThrow({ where: { id } }));
    await dispatchPending(db, failing);
    expect(await one()).toMatchObject({ status: 'PENDING', attempts: MAX_ATTEMPTS - 1, lastError: 'provider down' });
    await dispatchPending(db, failing);
    expect(await one()).toMatchObject({ status: 'FAILED', attempts: MAX_ATTEMPTS });
  });
});

describe('the live screen', () => {
  it('counts today and lists the latest taps of its own school only', async () => {
    const today = schoolDay();
    const t = (clock: string) => instantAt(today, clock, ZONE);
    const admin = await db.global.user.findUniqueOrThrow({ where: { email: 'admin@ga.test' } });
    await db.run({ schoolId: a.schoolId }, async (tx) => {
      const base = { schoolId: a.schoolId, date: new Date(today), recordedByUserId: admin.id };
      await tx.attendanceMark.createMany({
        data: [
          { ...base, classId: a.homeroom.id, studentId: gita().id, status: 'PRESENT', source: 'RFID', arrivedAt: t('06:50'), departedAt: t('13:00') },
          { ...base, classId: a.homeroom.id, studentId: hadi().id, status: 'LATE', source: 'RFID', arrivedAt: t('07:40') },
          { ...base, classId: a.other.id, studentId: intan().id, status: 'SICK' },
        ],
      });
    });
    await tap('EEEE0002');

    const live = await data(get('admin', '/gate/live'));
    expect(live.date).toBe(today);
    expect(live.counts).toEqual({ students: 4, present: 1, late: 1, sick: 1, excused: 0, absent: 0, notYet: 1, departed: 1, leftEarly: 1 });
    expect(live.recent[0]).toMatchObject({ identifier: 'EEEE0002', result: 'UNKNOWN_CREDENTIAL', holder: null, device: { name: 'Gerbang Depan' } });
    expect(live.devices).toMatchObject([{ name: 'Gerbang Depan', online: true }]);

    const other = await data(get('adminB', '/gate/live'));
    expect(other.counts).toMatchObject({ students: 2, present: 0, notYet: 2 });
    expect(other.recent).toEqual([]);
    expect(other.devices).toEqual([]);
    for (const who of ['teacher', 'student', 'guardian']) expect(await status(get(who, '/gate/live'))).toBe(403);
  });

  it('tells a guardian in the app that the child arrived and went home', async () => {
    const titles = (await data(get('guardian', '/notifications'))).map((item: { title: string }) => item.title);
    expect(titles).toEqual(expect.arrayContaining(['Tiba di sekolah: Gita', 'Pulang dari sekolah: Gita']));
    const own = (await data(get('student', '/notifications'))).map((item: { title: string }) => item.title);
    expect(own).not.toContain('Tiba di sekolah: Gita');
  });
});

describe('school days', () => {
  const weekdayOf = (date: string) => new Date(date).getUTCDay() || 7;
  const joko = () => a.students[3];

  it('are Monday to Friday until the school chooses, which only an administrator does', async () => {
    for (const who of ['admin', 'teacher', 'student', 'guardian', 'adminB']) {
      expect(await data(get(who, '/settings/school-days'))).toEqual({ schoolDays: [1, 2, 3, 4, 5] });
    }
    for (const schoolDays of [[], [0], [8], [1, 1], [1.5], ['senin']]) {
      expect(await status(put('admin', '/settings/school-days', { schoolDays }))).toBe(400);
    }
    for (const who of ['teacher', 'student', 'guardian']) expect(await status(put(who, '/settings/school-days', { schoolDays: [1, 2, 3, 4, 5, 6] }))).toBe(403);
    expect(await data(put('admin', '/settings/school-days', { schoolDays: [6, 1, 2, 3, 4, 5] }))).toEqual({ schoolDays: [1, 2, 3, 4, 5, 6] });
    expect(await data(get('student', '/settings/school-days'))).toEqual({ schoolDays: [1, 2, 3, 4, 5, 6] });
    // Another school keeps its own.
    expect(await data(get('adminB', '/settings/school-days'))).toEqual({ schoolDays: [1, 2, 3, 4, 5] });
  });

  it('decide whether a tap at the gate records an arrival, and what the live screen says about today', async () => {
    expect(await status(post('admin', '/credentials', { kind: 'RFID_CARD', identifier: 'A0A0A004', studentId: joko().id }))).toBe(201);
    const marks = () => db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceMark.count({ where: { studentId: joko().id, date: new Date(DAY), subjectId: null } }));
    const allBut = (weekday: number) => [1, 2, 3, 4, 5, 6, 7].filter((value) => value !== weekday);

    expect(await status(put('admin', '/settings/school-days', { schoolDays: allBut(weekdayOf(DAY)) }))).toBe(200);
    expect(await tap('A0A0A004', '07:05')).toMatchObject({ result: 'ACCEPTED', effect: 'NOT_SCHOOL_DAY' });
    expect(await marks()).toBe(0);

    // The same weekday made a school day, for instance a school that also has lessons on Saturday.
    expect(await status(put('admin', '/settings/school-days', { schoolDays: [1, 2, 3, 4, 5, 6, 7] }))).toBe(200);
    expect(await tap('A0A0A004', '07:10')).toMatchObject({ result: 'ACCEPTED', effect: 'PRESENT' });
    expect(await marks()).toBe(1);

    const today = schoolDay();
    expect(await status(put('admin', '/settings/school-days', { schoolDays: allBut(weekdayOf(today)) }))).toBe(200);
    expect(await data(get('admin', '/gate/live'))).toMatchObject({ schoolDay: false, settings: { schoolDays: allBut(weekdayOf(today)) } });
    expect(await status(put('admin', '/settings/school-days', { schoolDays: [weekdayOf(today)] }))).toBe(200);
    expect((await data(get('admin', '/gate/live'))).schoolDay).toBe(true);
    expect(await status(put('admin', '/settings/school-days', { schoolDays: [1, 2, 3, 4, 5] }))).toBe(200);
    const audited = await db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.count({ where: { schoolId: a.schoolId, action: 'settings.school_days' } }));
    expect(audited).toBe(6); // one save in the test above, five here
  });
});
