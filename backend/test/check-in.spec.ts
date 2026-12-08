// Students checking in for the lesson that is running, the school switch for it, the teacher's hand that still wins,
// and naming a homeroom teacher. Two schools, CA and CB, so every new route is also tried across schools.
// Lessons are placed around the school's clock at the time the tests run, so the outcome does not depend on the hour.
import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { localTime, minutesOf } from '../src/common/school-time.js';
import { configureApp } from '../src/configure-app.js';
import { Db } from '../src/database/db.js';
import { seedSchool } from '../src/seed-data.js';

const ORIGIN = 'http://localhost:3000';
const ZONE = 'Asia/Jakarta';
const password = `Test-${randomBytes(12).toString('base64url')}`;
type School = NonNullable<Awaited<ReturnType<typeof seedSchool>>>;

let app: NestExpressApplication;
let db: Db;
let a: School;
let b: School;
const cookies: Record<string, string> = {};
const ids: Record<string, string> = {};

const server = () => app.getHttpServer();
const get = (who: string, url: string) => request(server()).get(`/v1${url}`).set('Cookie', cookies[who]);
const send = (method: 'post' | 'put', who: string, url: string, body: object) => request(server())[method](`/v1${url}`).set('Origin', ORIGIN).set('Cookie', cookies[who]).send(body);
const post = (who: string, url: string, body: object = {}) => send('post', who, url, body);
const put = (who: string, url: string, body: object) => send('put', who, url, body);
const status = async (call: request.Test) => (await call).status;
async function data(call: request.Test) {
  const response = await call;
  expect([response.status, response.body.error?.message]).toEqual([200, undefined]);
  return response.body.data;
}
async function created(who: string, url: string, body: object) {
  const response = await post(who, url, body);
  expect([url, response.status, response.body.error?.message]).toEqual([url, 201, undefined]);
  return response.body.data.id as string;
}
const login = async (email: string) => {
  const response = await request(server()).post('/v1/auth/login').set('Origin', ORIGIN).send({ email, password });
  expect([email, response.status]).toEqual([email, 200]);
  return (response.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
};

const schoolDay = (offset = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date(Date.now() + offset * 86_400_000));
const TODAY = schoolDay();
const WEEKDAY = new Date(TODAY).getUTCDay() || 7;
// The gate treats Saturday and Sunday as days off and records nothing; the homeroom teacher's mark still counts.
const WEEKEND = WEEKDAY >= 6;
const CARD = 'C0FFEE01';
const NOW = minutesOf(localTime(new Date(), ZONE));
const clockAt = (minutes: number) => {
  const kept = Math.min(Math.max(minutes, 0), 23 * 60 + 59);
  return `${String(Math.floor(kept / 60)).padStart(2, '0')}:${String(kept % 60).padStart(2, '0')}`;
};
// One class cannot have two lessons at once, so the open lessons follow each other:
// Matematika started five minutes ago, Seni Budaya starts in five (check-in opens ten minutes before a lesson).
const running = () => ({ startTime: clockAt(NOW - 5), endTime: clockAt(NOW + 4) });
const startingSoon = () => ({ startTime: clockAt(NOW + 5), endTime: clockAt(NOW + 30) });
const ayu = () => a.students[0];
const tap = () => data(post('admin', `/devices/${ids.gate}/simulate-tap`, { identifier: CARD }));
/** A tap sent the way a real reader sends it, at a chosen time (readers may run up to five minutes ahead). */
const readerTap = async (occurredAt: Date) => {
  const response = await request(server())
    .post('/v1/devices/events')
    .set('X-Device-Token', ids.gateToken)
    .send({ events: [{ eventKey: `test-${randomBytes(6).toString('hex')}`, identifier: CARD, occurredAt: occurredAt.toISOString() }] });
  expect(response.status).toBe(200);
  return response.body.data.results[0] as { result: string; effect: string | null };
};
const daily = (status: string) =>
  put('teacher', '/attendance/roll', { classId: a.homeroom.id, date: TODAY, entries: [{ studentId: ayu().id, status }] });

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  db = app.get(Db);
  a = (await seedSchool(db, { code: 'CA', name: 'Sekolah CA', domain: 'ca.test', password, students: ['Ayu', 'Bayu', 'Citra', 'Dewa'] }))!;
  b = (await seedSchool(db, { code: 'CB', name: 'Sekolah CB', domain: 'cb.test', password, students: ['Eka', 'Fajar'] }))!;
  for (const school of [a, b]) {
    await db.run({ schoolId: school.schoolId }, async (tx) => {
      await tx.academicYear.updateMany({ where: { schoolId: school.schoolId }, data: { startDate: new Date(schoolDay(-100)), endDate: new Date(schoolDay(100)) } });
      await tx.classStudent.updateMany({ where: { schoolId: school.schoolId }, data: { startDate: new Date(schoolDay(-60)) } });
    });
  }
  for (const [who, email] of Object.entries({ admin: 'admin@ca.test', teacher: 'guru@ca.test', student: 'siswa@ca.test', guardian: 'ortu@ca.test', adminB: 'admin@cb.test', studentB: 'siswa@cb.test' })) {
    cookies[who] = await login(email);
  }
  ids.math = await created('admin', '/subjects', { code: 'mtk', name: 'Matematika' });
  ids.art = await created('admin', '/subjects', { code: 'snb', name: 'Seni Budaya' });
  ids.pe = await created('admin', '/subjects', { code: 'pjk', name: 'Olahraga' });
  ids.history = await created('admin', '/subjects', { code: 'sej', name: 'Sejarah' });
  const lesson = (subjectId: string, times: { startTime: string; endTime: string }, extra: object = {}) =>
    created('admin', '/lessons', { classId: a.homeroom.id, subjectId, teacherId: a.teacher.id, weekday: WEEKDAY, ...times, ...extra });
  ids.mathNow = await lesson(ids.math, running());
  ids.artSoon = await lesson(ids.art, startingSoon());
  // Some hours leave no room for a lesson that is over, or one that is still to come.
  if (NOW >= 60) ids.historyDone = await lesson(ids.history, { startTime: '00:00', endTime: clockAt(NOW - 30) });
  if (NOW <= 22 * 60) ids.peLater = await lesson(ids.pe, { startTime: clockAt(NOW + 31), endTime: clockAt(NOW + 90) });
  ids.otherDay = await lesson(ids.pe, { startTime: '00:00', endTime: '23:59' }, { weekday: (WEEKDAY % 7) + 1 });
  // The other class is taught by a second teacher, since one teacher cannot be in two rooms at once.
  const second = await created('admin', '/teachers', { employeeNumber: 'G-003', fullName: 'Pak Guru Kedua' });
  ids.otherClass = await created('admin', '/lessons', { classId: a.other.id, subjectId: ids.math, teacherId: second, weekday: WEEKDAY, ...running() });
  const reader = await post('admin', '/devices', { name: 'Gerbang (simulasi)', kind: 'RFID_READER', location: 'Gerbang' });
  expect(reader.status).toBe(201);
  const gate = reader.body.data as { id: string; token: string };
  ids.gate = gate.id;
  ids.gateToken = gate.token;
  await created('admin', '/credentials', { kind: 'RFID_CARD', identifier: CARD, studentId: ayu().id });
  const subjectB = await created('adminB', '/subjects', { code: 'mtk', name: 'Matematika' });
  ids.lessonB = await created('adminB', '/lessons', { classId: b.homeroom.id, subjectId: subjectB, teacherId: b.teacher.id, weekday: WEEKDAY, ...running() });
});

afterAll(async () => {
  await app?.close();
});

describe('the school switch', () => {
  it('is off until an administrator turns it on, and nobody checks in meanwhile', async () => {
    expect(await data(get('admin', '/settings/check-in'))).toEqual({ studentCheckIn: false });
    for (const who of ['teacher', 'student', 'guardian']) {
      expect(await status(get(who, '/settings/check-in'))).toBe(403);
      expect(await status(put(who, '/settings/check-in', { studentCheckIn: true }))).toBe(403);
    }
    const today = await data(get('student', '/attendance/check-in'));
    expect(today).toMatchObject({ enabled: false, date: TODAY, className: a.homeroom.name });
    expect(today.blocked).toMatch(/diisi oleh guru/);
    expect(await status(post('student', '/attendance/check-in', { lessonId: ids.mathNow }))).toBe(403);
    expect(await status(put('admin', '/settings/check-in', { studentCheckIn: 'ya' }))).toBe(400);
    expect(await data(put('admin', '/settings/check-in', { studentCheckIn: true }))).toEqual({ studentCheckIn: true });
    // Another school's switch is its own.
    expect(await data(get('adminB', '/settings/check-in'))).toEqual({ studentCheckIn: false });
    expect(await status(post('studentB', '/attendance/check-in', { lessonId: ids.lessonB }))).toBe(403);
  });
});

describe('checking in', () => {
  it("lists today's lessons of the student's own class with whether each is open", async () => {
    const today = await data(get('student', '/attendance/check-in'));
    // Listed before the student is at school, so they can see what is coming.
    expect(today).toMatchObject({ enabled: true, arrival: null });
    const byId = Object.fromEntries(today.lessons.map((row: { id: string }) => [row.id, row]));
    expect(byId[ids.mathNow]).toMatchObject({ subject: 'Matematika', teacher: 'Ibu Guru Contoh', state: 'OPEN', mark: null });
    expect(byId[ids.artSoon]).toMatchObject({ subject: 'Seni Budaya', state: 'OPEN', mark: null });
    if (ids.historyDone) expect(byId[ids.historyDone].state).toBe('CLOSED');
    if (ids.peLater) expect(byId[ids.peLater].state).toBe('UPCOMING');
    expect(byId[ids.otherDay]).toBeUndefined();
    expect(byId[ids.otherClass]).toBeUndefined();
    for (const who of ['admin', 'teacher', 'guardian']) expect(await status(get(who, '/attendance/check-in'))).toBe(403);
  });

  it('waits until the student is at school today: tapped in at the gate, or marked present by the homeroom teacher', async () => {
    const before = await data(get('student', '/attendance/check-in'));
    expect(before).toMatchObject({ enabled: true, arrival: null, blocked: expect.stringMatching(/gerbang/) });
    const refused = await post('student', '/attendance/check-in', { lessonId: ids.artSoon });
    expect([refused.status, refused.body.error?.message]).toEqual([400, before.blocked]);

    const tapped = await tap();
    if (WEEKEND) {
      expect(tapped.effect).toBe('NOT_SCHOOL_DAY');
      expect(await status(daily('PRESENT'))).toBe(200);
    } else {
      expect(['PRESENT', 'LATE']).toContain(tapped.effect);
      expect((await data(get('student', '/attendance/check-in'))).arrival).toMatchObject({ source: 'RFID', time: expect.stringMatching(/^\d\d:\d\d$/), leftTime: null });
    }

    // Sick, excused or absent for the day: no lesson check-in, whatever the gate said.
    expect(await status(daily('SICK'))).toBe(200);
    const sick = await data(get('student', '/attendance/check-in'));
    expect(sick.blocked).toMatch(/Sakit/);
    expect(await status(post('student', '/attendance/check-in', { lessonId: ids.artSoon }))).toBe(400);
    // Forgot the card: the homeroom teacher's tick is enough.
    expect(await status(daily('PRESENT'))).toBe(200);
    expect(await data(get('student', '/attendance/check-in'))).toMatchObject({ blocked: null, arrival: { status: 'PRESENT', source: 'MANUAL', time: null } });
    const lessonMarks = await db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceMark.count({ where: { studentId: ayu().id, subjectId: { not: null } } }));
    expect(lessonMarks).toBe(0);
  });

  it('marks the student present once, for a running lesson of their class only', async () => {
    // Checking in a few minutes before the lesson starts counts as on time.
    const first = await data(post('student', '/attendance/check-in', { lessonId: ids.artSoon }));
    expect(first).toEqual({ recorded: true, status: 'PRESENT', source: 'SELF' });
    expect(await data(post('student', '/attendance/check-in', { lessonId: ids.artSoon }))).toEqual({ recorded: false, status: 'PRESENT', source: 'SELF' });
    const marks = await db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceMark.findMany({ where: { studentId: ayu().id, subjectId: { not: null } } }));
    expect(marks).toHaveLength(1);
    expect(marks[0]).toMatchObject({ subjectId: ids.art, classId: a.homeroom.id, status: 'PRESENT', source: 'SELF', arrivedAt: expect.any(Date) });
    const row = (await data(get('student', '/attendance/check-in'))).lessons.find((lesson: { id: string }) => lesson.id === ids.artSoon);
    expect(row.mark).toEqual({ status: 'PRESENT', source: 'SELF', time: expect.stringMatching(/^\d\d:\d\d$/) });

    expect(await status(post('student', '/attendance/check-in', { lessonId: ids.otherClass }))).toBe(404);
    expect(await status(post('student', '/attendance/check-in', { lessonId: ids.lessonB }))).toBe(404);
    expect(await status(post('student', '/attendance/check-in', { lessonId: ids.otherDay }))).toBe(400);
    if (ids.historyDone) expect(await status(post('student', '/attendance/check-in', { lessonId: ids.historyDone }))).toBe(400);
    if (ids.peLater) expect(await status(post('student', '/attendance/check-in', { lessonId: ids.peLater }))).toBe(400);
    expect(await status(post('student', '/attendance/check-in', { lessonId: 'bukan-id' }))).toBe(400);
    for (const who of ['admin', 'teacher', 'guardian']) expect(await status(post(who, '/attendance/check-in', { lessonId: ids.mathNow }))).toBe(403);
    const audited = await db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.count({ where: { schoolId: a.schoolId, action: 'attendance.check_in' } }));
    expect(audited).toBe(1);
  });

  it("counts a check-in after the school's grace period as late", async () => {
    // Matematika started five minutes ago; with no grace period the student is late.
    expect(await status(put('admin', '/settings/attendance', { lateAfterMinutes: 0 }))).toBe(200);
    expect(await data(post('student', '/attendance/check-in', { lessonId: ids.mathNow }))).toEqual({ recorded: true, status: 'LATE', source: 'SELF' });
    expect(await status(put('admin', '/settings/attendance', { lateAfterMinutes: 15 }))).toBe(200);
  });

  it("shows the teacher who checked in and when, and the teacher's tick still wins", async () => {
    const roll = await data(get('teacher', `/attendance/roll?classId=${a.homeroom.id}&date=${TODAY}&subjectId=${ids.math}`));
    const own = roll.students.find((row: { studentId: string }) => row.studentId === ayu().id);
    expect(own).toMatchObject({ status: 'LATE', source: 'SELF', arrivedTime: expect.stringMatching(/^\d\d:\d\d$/) });
    expect(await status(put('teacher', '/attendance/roll', { classId: a.homeroom.id, date: TODAY, subjectId: ids.math, entries: [{ studentId: ayu().id, status: 'ABSENT', note: 'Tidak ada di kelas' }] }))).toBe(200);
    expect(await data(post('student', '/attendance/check-in', { lessonId: ids.mathNow }))).toEqual({ recorded: false, status: 'ABSENT', source: 'MANUAL' });
    const after = await data(get('teacher', `/attendance/roll?classId=${a.homeroom.id}&date=${TODAY}&subjectId=${ids.math}`));
    expect(after.students.find((row: { studentId: string }) => row.studentId === ayu().id)).toMatchObject({ status: 'ABSENT', source: 'MANUAL', arrivedTime: null });
  });

  it('stops once the student has tapped out at the gate', async () => {
    if (NOW < 1 || NOW > 23 * 60 + 55) return;
    expect(await status(put('admin', '/settings/attendance', { lateAfterMinutes: 15, departureStart: clockAt(NOW - 1) }))).toBe(200);
    // Two minutes ahead, past the minute in which the same card is ignored after the morning tap.
    expect((await readerTap(new Date(Date.now() + 120_000))).effect).toMatch(/^LEFT/);
    const after = await data(get('student', '/attendance/check-in'));
    expect(after.blocked).toMatch(/pulang/);
    expect(after.arrival.leftTime).toMatch(/^\d\d:\d\d$/);
    expect(await status(post('student', '/attendance/check-in', { lessonId: ids.mathNow }))).toBe(400);
    expect(await status(put('admin', '/settings/attendance', { lateAfterMinutes: 15 }))).toBe(200);
  });

  it('stops when the school turns it off again', async () => {
    expect(await status(put('admin', '/settings/check-in', { studentCheckIn: false }))).toBe(200);
    expect(await status(post('student', '/attendance/check-in', { lessonId: ids.mathNow }))).toBe(403);
  });
});

describe('homeroom teacher', () => {
  it('is named by an administrator and then keeps the daily roll call of that class', async () => {
    ids.otherTeacher = await created('admin', '/teachers', { employeeNumber: 'G-002', fullName: 'Pak Wali Baru', account: { email: 'wali@ca.test', password } });
    cookies.newHomeroom = await login('wali@ca.test');
    const daily = async (who: string) =>
      ((await data(get(who, '/attendance/classes'))).classes as { id: string; daily: boolean }[]).find((row) => row.id === a.other.id)?.daily ?? false;
    expect(await daily('newHomeroom')).toBe(false);
    expect(await status(put('newHomeroom', '/attendance/roll', { classId: a.other.id, date: TODAY, entries: [{ studentId: a.students[2].id, status: 'PRESENT' }] }))).toBe(404); // a class the teacher has nothing to do with is hidden

    expect(await status(put('teacher', `/classes/${a.other.id}/homeroom`, { teacherId: ids.otherTeacher }))).toBe(403);
    expect(await status(put('adminB', `/classes/${a.other.id}/homeroom`, { teacherId: b.teacher.id }))).toBe(404);
    expect(await status(put('admin', `/classes/${a.other.id}/homeroom`, { teacherId: b.teacher.id }))).toBe(404);
    expect(await status(put('admin', `/classes/${a.other.id}/homeroom`, {}))).toBe(400);
    const named = await data(put('admin', `/classes/${a.other.id}/homeroom`, { teacherId: ids.otherTeacher }));
    expect(named.homeroomTeacher).toEqual({ id: ids.otherTeacher, fullName: 'Pak Wali Baru' });

    expect(await daily('newHomeroom')).toBe(true);
    expect(await status(put('newHomeroom', '/attendance/roll', { classId: a.other.id, date: TODAY, entries: [{ studentId: a.students[2].id, status: 'SICK' }] }))).toBe(200);
    expect((await data(get('newHomeroom', '/classes'))).map((row: { id: string }) => row.id)).toEqual([a.other.id]);

    expect((await data(put('admin', `/classes/${a.other.id}/homeroom`, { teacherId: null }))).homeroomTeacher).toBeNull();
    expect(await daily('newHomeroom')).toBe(false);
    const audited = await db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.count({ where: { schoolId: a.schoolId, action: 'class.homeroom' } }));
    expect(audited).toBe(2);
  });
});
