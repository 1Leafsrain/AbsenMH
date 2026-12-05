// Hand-ticked attendance, recaps, sick and permission notices, and the walls around them.
import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { Db } from '../src/database/db.js';
import { seedSchool } from '../src/seed-data.js';

const ORIGIN = 'http://localhost:3000';
const password = `Test-${randomBytes(12).toString('base64url')}`;
type School = NonNullable<Awaited<ReturnType<typeof seedSchool>>>;

let app: NestExpressApplication;
let db: Db;
let a: School;
let b: School;
const cookies: Record<string, string> = {};
const ids: Record<string, string> = {};

const server = () => app.getHttpServer();
const send = (method: 'post' | 'put' | 'delete', who: string, url: string, body?: object) => {
  const call = request(server())[method](`/v1${url}`).set('Origin', ORIGIN).set('Cookie', cookies[who]);
  return body ? call.send(body) : call;
};
const get = (who: string, url: string) => request(server()).get(`/v1${url}`).set('Cookie', cookies[who]);
const post = (who: string, url: string, body: object = {}) => send('post', who, url, body);
const put = (who: string, url: string, body: object) => send('put', who, url, body);
const del = (who: string, url: string) => send('delete', who, url);
const status = async (call: request.Test) => (await call).status;

async function created(who: string, url: string, body: object) {
  const response = await post(who, url, body);
  expect([url, response.status, response.body.error?.message]).toEqual([url, 201, undefined]);
  return response.body.data.id as string;
}
async function data(call: request.Test) {
  const response = await call;
  expect([response.status, response.body.error?.message]).toEqual([200, undefined]);
  return response.body.data;
}
const schoolDay = (offset = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(Date.now() + offset * 86_400_000));
const roll = (who: string, classId: string, date: string, subjectId?: string) =>
  get(who, `/attendance/roll?classId=${classId}&date=${date}${subjectId ? `&subjectId=${subjectId}` : ''}`);
const mark = (who: string, classId: string, date: string, entries: object[], subjectId?: string) =>
  put(who, '/attendance/roll', { classId, date, subjectId, entries });

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  db = app.get(Db);
  a = (await seedSchool(db, { code: 'AA', name: 'Sekolah AA', domain: 'aa.test', password, students: ['Ayu', 'Budi', 'Cici', 'Dodi'] }))!;
  b = (await seedSchool(db, { code: 'AB', name: 'Sekolah AB', domain: 'ab.test', password, students: ['Eko', 'Fani'] }))!;
  // The tests move around "today", so the school year and the class memberships must surround it.
  for (const school of [a, b]) {
    await db.run({ schoolId: school.schoolId }, async (tx) => {
      await tx.academicYear.updateMany({
        where: { schoolId: school.schoolId }, data: { startDate: new Date(schoolDay(-100)), endDate: new Date(schoolDay(100)) },
      });
      await tx.classStudent.updateMany({ where: { schoolId: school.schoolId }, data: { startDate: new Date(schoolDay(-60)) } });
    });
  }
  const login = async (who: string, email: string) => {
    const response = await request(server()).post('/v1/auth/login').set('Origin', ORIGIN).send({ email, password });
    expect(response.status).toBe(200);
    cookies[who] = response.headers['set-cookie'][0].split(';')[0];
  };
  for (const [who, email] of Object.entries({ admin: 'admin@aa.test', teacher: 'guru@aa.test', student: 'siswa@aa.test', guardian: 'ortu@aa.test', adminB: 'admin@ab.test' })) {
    await login(who, email);
  }
  const subjectTeacher = await created('admin', '/teachers', {
    employeeNumber: 'G-002', fullName: 'Guru Mapel Contoh', account: { email: 'mapel@aa.test', password },
  });
  await login('mapel', 'mapel@aa.test');
  ids.subject = await created('admin', '/subjects', { code: 'mtk', name: 'Matematika' });
  ids.subjectB = await created('adminB', '/subjects', { code: 'mtk', name: 'Matematika' });
  await created('admin', '/lessons', { classId: a.homeroom.id, subjectId: ids.subject, teacherId: subjectTeacher, weekday: 1, startTime: '07:00', endTime: '08:30' });
});

afterAll(async () => {
  await app?.close();
});

describe('daily and subject roll calls', () => {
  it('lets the homeroom teacher tick the day and correct it, keeping an audit trail', async () => {
    const [ayu, budi, cici] = a.students;
    const empty = await data(roll('teacher', a.homeroom.id, schoolDay()));
    expect(empty).toMatchObject({ recorded: false, readOnlyReason: null, canContactGuardians: true });
    expect(empty.students.map((row: { fullName: string }) => row.fullName)).toEqual(['Ayu', 'Budi']);
    const entries = [{ studentId: ayu.id, status: 'PRESENT' }, { studentId: budi.id, status: 'ABSENT', note: 'Tanpa kabar' }];
    expect(await data(mark('teacher', a.homeroom.id, schoolDay(), entries))).toEqual({ added: 2, changed: 0 });
    expect(await data(mark('teacher', a.homeroom.id, schoolDay(), entries))).toEqual({ added: 0, changed: 0 });
    expect(await data(mark('teacher', a.homeroom.id, schoolDay(), [{ studentId: ayu.id, status: 'LATE' }]))).toEqual({ added: 0, changed: 1 });
    const saved = await data(roll('teacher', a.homeroom.id, schoolDay()));
    expect(saved.students.map((row: { status: string }) => row.status)).toEqual(['LATE', 'ABSENT']);
    const trail = await db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.count({ where: { action: 'attendance.change', targetId: ayu.id } }));
    expect(trail).toBe(1);

    expect(await status(mark('teacher', a.homeroom.id, schoolDay(), [entries[0], entries[0]]))).toBe(400);
    expect(await status(mark('teacher', a.homeroom.id, schoolDay(), [{ studentId: cici.id, status: 'PRESENT' }]))).toBe(400);
    expect(await status(mark('teacher', a.homeroom.id, schoolDay(1), entries))).toBe(400);
    expect(await status(mark('teacher', a.homeroom.id, schoolDay(-8), entries))).toBe(400);
    expect(await status(mark('admin', a.homeroom.id, schoolDay(-8), entries))).toBe(200);
    expect(await status(mark('admin', a.homeroom.id, schoolDay(-70), entries))).toBe(400);
    expect(await status(mark('admin', a.homeroom.id, schoolDay(-120), entries))).toBe(400);
  });

  it('keeps subject attendance with the teacher who has it on the timetable', async () => {
    const [ayu] = a.students;
    const entry = [{ studentId: ayu.id, status: 'EXCUSED' }];
    expect(await status(roll('mapel', a.homeroom.id, schoolDay()))).toBe(403);
    expect(await status(mark('mapel', a.homeroom.id, schoolDay(), entry))).toBe(403);
    expect(await status(mark('mapel', a.homeroom.id, schoolDay(), entry, ids.subject))).toBe(200);
    const homeroomView = await data(roll('teacher', a.homeroom.id, schoolDay(), ids.subject));
    expect(homeroomView.readOnlyReason).toContain('melihat');
    expect(await status(mark('teacher', a.homeroom.id, schoolDay(), entry, ids.subject))).toBe(403);
    // The lesson's mark and the day's mark live side by side.
    expect((await data(roll('teacher', a.homeroom.id, schoolDay()))).students[0].status).toBe('LATE');
    const choices = (await data(get('mapel', '/attendance/classes'))).classes;
    expect(choices).toEqual([expect.objectContaining({ id: a.homeroom.id, daily: false, subjects: [expect.objectContaining({ canRecord: true })] })]);
    // A class the teacher has nothing to do with does not exist for them.
    expect(await status(roll('mapel', a.other.id, schoolDay()))).toBe(404);
    expect(await status(roll('teacher', a.other.id, schoolDay()))).toBe(404);
    expect(await status(mark('teacher', a.other.id, schoolDay(), [{ studentId: a.students[2].id, status: 'PRESENT' }]))).toBe(404);
    for (const who of ['student', 'guardian']) {
      expect(await status(roll(who, a.homeroom.id, schoolDay()))).toBe(403);
      expect(await status(mark(who, a.homeroom.id, schoolDay(), entry))).toBe(403);
      expect(await status(get(who, `/attendance/recap?classId=${a.homeroom.id}`))).toBe(403);
    }
  });

  it('totals a period for the class and for each family', async () => {
    const [ayu, budi] = a.students;
    const recap = await data(get('teacher', `/attendance/recap?classId=${a.homeroom.id}`));
    expect(recap).toMatchObject({ recordedDays: 2, subject: null });
    const of = (rows: { studentId: string }[], studentId: string) => rows.find((row) => row.studentId === studentId);
    expect(of(recap.students, ayu.id)).toMatchObject({ total: 2, rate: 100, counts: { PRESENT: 1, LATE: 1 }, marks: null });
    expect(of(recap.students, budi.id)).toMatchObject({ total: 2, rate: 0, counts: { ABSENT: 2 } });
    const week = await data(get('admin', `/attendance/recap?classId=${a.homeroom.id}&from=${schoolDay(-10)}&to=${schoolDay()}`));
    expect(of(week.students, budi.id)).toMatchObject({ marks: { [schoolDay()]: 'ABSENT', [schoolDay(-8)]: 'ABSENT' } });
    expect(await status(get('admin', `/attendance/recap?classId=${a.homeroom.id}&from=${schoolDay()}&to=${schoolDay(-1)}`))).toBe(400);
    expect(await status(get('mapel', `/attendance/recap?classId=${a.homeroom.id}`))).toBe(403);
    expect((await data(get('mapel', `/attendance/recap?classId=${a.homeroom.id}&subjectId=${ids.subject}`))).students[0].counts.EXCUSED).toBe(1);

    const staff = await data(get('teacher', '/attendance/summary'));
    expect(staff.classes).toEqual([expect.objectContaining({ id: a.homeroom.id, takenToday: true })]);
    for (const who of ['student', 'guardian']) {
      const mine = await data(get(who, '/attendance/summary'));
      expect([who, mine.students.map((row: { id: string }) => row.id), mine.classes]).toEqual([who, [ayu.id], []]);
    }
    const period = `from=${schoolDay(-30)}&to=${schoolDay()}`;
    const history = await data(get('guardian', `/attendance/students/${ayu.id}?${period}`));
    expect(history.daily.total).toBe(2);
    expect(history.marks.map((row: { subject: string | null }) => row.subject).filter(Boolean)).toEqual(['Matematika']);
    for (const who of ['student', 'guardian', 'mapel']) {
      expect([who, await status(get(who, `/attendance/students/${budi.id}?${period}`))]).toEqual([who, 404]);
    }
  });

  it('tells the family about an unexplained absence', async () => {
    expect(await status(mark('admin', a.homeroom.id, schoolDay(-1), [{ studentId: a.students[0].id, status: 'ABSENT' }]))).toBe(200);
    const notices = (await data(get('guardian', '/notifications'))).filter((row: { href: string }) => row.href === '/m/absensi');
    expect(notices).toEqual([expect.objectContaining({ title: 'Tercatat alpa: Ayu', date: schoolDay(-1) })]);
  });
});

describe('sick and permission notices', () => {
  const notice = (studentId: string, from: number, to: number, kind = 'SICK') =>
    ({ studentId, kind, startDate: schoolDay(from), endDate: schoolDay(to), reason: 'Demam (data uji).' });

  it('goes from the family to the homeroom teacher and explains the ticked absence', async () => {
    const [ayu, budi] = a.students;
    expect(await status(post('guardian', '/leave-requests', notice(budi.id, 0, 0)))).toBe(404);
    expect(await status(post('guardian', '/leave-requests', notice(ayu.id, -20, -19)))).toBe(400);
    expect(await status(post('guardian', '/leave-requests', notice(ayu.id, 0, -1)))).toBe(400);
    expect(await status(post('admin', '/leave-requests', notice(ayu.id, 0, 40)))).toBe(400);
    ids.leave = await created('guardian', '/leave-requests', notice(ayu.id, -1, 1));
    expect(await status(post('student', '/leave-requests', notice(ayu.id, 1, 2)))).toBe(409);

    const view = await data(roll('mapel', a.homeroom.id, schoolDay(), ids.subject));
    expect(view.students[0].leave).toEqual({ kind: 'SICK', status: 'PENDING' });
    expect(JSON.stringify(view)).not.toContain('Demam');
    expect(await data(get('mapel', '/leave-requests'))).toEqual([]);
    expect(await status(post('mapel', `/leave-requests/${ids.leave}/review`, { approve: true }))).toBe(404);
    expect(await status(post('guardian', `/leave-requests/${ids.leave}/review`, { approve: true }))).toBe(403);
    expect((await data(get('teacher', '/notifications'))).some((row: { href: string }) => row.href === '/m/izin')).toBe(true);
    const [waiting] = await data(get('teacher', '/leave-requests?status=PENDING'));
    expect(waiting).toMatchObject({ id: ids.leave, canReview: true, canWithdraw: false });

    expect(await status(post('teacher', `/leave-requests/${ids.leave}/review`, { approve: true }))).toBe(200);
    expect(await status(post('admin', `/leave-requests/${ids.leave}/review`, { approve: false }))).toBe(409);
    expect(await status(del('guardian', `/leave-requests/${ids.leave}`))).toBe(404);
    expect((await data(roll('admin', a.homeroom.id, schoolDay(-1)))).students[0].status).toBe('SICK');
    // What the teacher saw that is not an unexplained absence stays as it was.
    expect((await data(roll('admin', a.homeroom.id, schoolDay()))).students[0].status).toBe('LATE');
  });

  it('can be withdrawn before a decision, and counts at once when staff write it', async () => {
    const [ayu, budi] = a.students;
    const own = await created('student', '/leave-requests', notice(ayu.id, 5, 5, 'EXCUSED'));
    expect(await status(del('guardian', `/leave-requests/${own}`))).toBe(404);
    expect(await status(del('student', `/leave-requests/${own}`))).toBe(200);
    const phoned = await post('teacher', '/leave-requests', notice(budi.id, -8, 0, 'EXCUSED'));
    expect(phoned.body.data.status).toBe('APPROVED');
    expect((await data(roll('teacher', a.homeroom.id, schoolDay()))).students[1].status).toBe('EXCUSED');
    expect(await status(post('teacher', '/leave-requests', notice(a.students[2].id, 0, 0)))).toBe(404);
    expect((await data(get('guardian', '/leave-requests'))).every((row: { studentId: string }) => row.studentId === ayu.id)).toBe(true);
  });
});

describe('isolation between schools', () => {
  it('cannot read, write, decide or relate another school’s attendance', async () => {
    const [ayu] = a.students;
    const waiting = await created('student', '/leave-requests', { studentId: ayu.id, kind: 'SICK', startDate: schoolDay(10), endDate: schoolDay(10), reason: 'Uji.' });
    const entry = [{ studentId: ayu.id, status: 'ABSENT' }];
    const period = `from=${schoolDay(-30)}&to=${schoolDay()}`;
    expect(await status(roll('adminB', a.homeroom.id, schoolDay()))).toBe(404);
    expect(await status(mark('adminB', a.homeroom.id, schoolDay(), entry))).toBe(404);
    expect(await status(mark('adminB', b.homeroom.id, schoolDay(), entry))).toBe(400);
    expect(await status(roll('adminB', b.homeroom.id, schoolDay(), ids.subject))).toBe(404);
    expect(await status(get('adminB', `/attendance/recap?classId=${a.homeroom.id}`))).toBe(404);
    expect(await status(get('adminB', `/attendance/students/${ayu.id}?${period}`))).toBe(404);
    expect(await status(post('adminB', '/leave-requests', { studentId: ayu.id, kind: 'SICK', startDate: schoolDay(), endDate: schoolDay(), reason: 'x' }))).toBe(404);
    expect(await status(post('adminB', `/leave-requests/${waiting}/review`, { approve: true }))).toBe(404);
    expect(await status(del('adminB', `/leave-requests/${waiting}`))).toBe(404);
    expect(await data(get('adminB', '/leave-requests'))).toEqual([]);
    const summary = await data(get('adminB', '/attendance/summary'));
    expect(summary.overall.total).toBe(0);
  });

  it('is enforced by the database as well', async () => {
    for (const model of ['attendanceMark', 'leaveRequest'] as const) {
      const own = await db.run({ schoolId: a.schoolId }, (tx) => (tx as any)[model].count());
      expect([model, own > 0]).toEqual([model, true]);
      expect([model, await (db.global as any)[model].count()]).toEqual([model, 0]);
      expect([model, await db.run({ schoolId: b.schoolId }, (tx) => (tx as any)[model].count())]).toEqual([model, 0]);
    }
    const foreign = {
      classId: a.homeroom.id, studentId: a.students[0].id, date: new Date(schoolDay(-3)), status: 'PRESENT' as const,
      recordedByUserId: a.students[0].id,
    };
    // Neither under another school's name, nor pointing at another school's rows.
    await expect(db.run({ schoolId: b.schoolId }, (tx) => tx.attendanceMark.createMany({ data: [{ ...foreign, schoolId: a.schoolId }] }))).rejects.toThrow();
    await expect(db.run({ schoolId: b.schoolId }, (tx) => tx.attendanceMark.createMany({ data: [{ ...foreign, schoolId: b.schoolId }] }))).rejects.toThrow();
    // One daily mark per student and date, although the subject column is empty.
    const today = { ...foreign, schoolId: a.schoolId, date: new Date(schoolDay()) };
    await expect(db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceMark.createMany({ data: [today] }))).rejects.toThrow();
    // The application cannot erase attendance.
    await expect(db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceMark.deleteMany({ where: { schoolId: a.schoolId } }))).rejects.toThrow();
  });
});
