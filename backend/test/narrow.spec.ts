// The versions that ADR 0007 to 0009 left narrow: notice attachments and cancellation, the history of attendance
// corrections, canteen stock, exam scores into grades and attendance on the report card.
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

/** A question paper with the given questions, and the ids of its questions in order. */
async function paper(who: string, subjectId: string, questions: object[]) {
  const paperId = await created(who, '/question-sets', { subjectId, gradeLevel: 10, kind: 'DAILY', title: 'Paket uji', questions });
  const response = await get(who, `/question-sets/${paperId}`);
  return { paperId, questionIds: response.body.data.questions.map((row: { id: string }) => row.id) as string[] };
}
async function data(call: request.Test) {
  const response = await call;
  expect([response.status, response.body.error?.message]).toEqual([200, undefined]);
  return response.body.data;
}
const schoolDay = (offset = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(Date.now() + offset * 86_400_000));
const mark = (who: string, classId: string, date: string, entries: object[]) => put(who, '/attendance/roll', { classId, date, entries });
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const upload = (who: string, purpose: string, name = 'surat.png') =>
  request(server())
    .post(`/v1/files?purpose=${purpose}&name=${encodeURIComponent(name)}`)
    .set('Origin', ORIGIN)
    .set('Cookie', cookies[who])
    .set('Content-Type', 'application/octet-stream')
    .send(png);

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  db = app.get(Db);
  a = (await seedSchool(db, { code: 'NA', name: 'Sekolah NA', domain: 'na.test', password, students: ['Ayu', 'Budi', 'Cici', 'Dodi'] }))!;
  b = (await seedSchool(db, { code: 'NB', name: 'Sekolah NB', domain: 'nb.test', password, students: ['Eko', 'Fani'] }))!;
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
  for (const [who, email] of Object.entries({
    admin: 'admin@na.test', teacher: 'guru@na.test', student: 'siswa@na.test', guardian: 'ortu@na.test', adminB: 'admin@nb.test', studentB: 'siswa@nb.test',
  })) {
    await login(who, email);
  }
  const subjectTeacher = await created('admin', '/teachers', {
    employeeNumber: 'G-002', fullName: 'Guru Mapel Contoh', account: { email: 'mapel@na.test', password },
  });
  await login('mapel', 'mapel@na.test');
  ids.subject = await created('admin', '/subjects', { code: 'mtk', name: 'Matematika' });
  await created('admin', '/lessons', { classId: a.homeroom.id, subjectId: ids.subject, teacherId: subjectTeacher, weekday: 1, startTime: '07:00', endTime: '08:30' });
});

afterAll(async () => {
  await app?.close();
});

describe('notice attachments and cancellation', () => {
  const notice = (studentId: string, from: number, to: number, extra: object = {}) =>
    ({ studentId, kind: 'SICK', startDate: schoolDay(from), endDate: schoolDay(to), reason: 'Demam (data uji).', ...extra });

  it('shares a doctor’s note only with the people who handle the notice', async () => {
    const [ayu] = a.students;
    const file = (await upload('guardian', 'LEAVE_NOTE')).body.data.id as string;
    // A note belongs to whoever uploaded it; another account cannot attach it to its own notice.
    expect(await status(post('student', '/leave-requests', notice(ayu.id, 3, 3, { fileId: file })))).toBe(404);
    ids.leave = await created('guardian', '/leave-requests', notice(ayu.id, 3, 3, { fileId: file }));
    const [listed] = await data(get('teacher', '/leave-requests'));
    expect(listed.file).toMatchObject({ id: file, name: 'surat.png' });

    for (const who of ['guardian', 'student', 'teacher', 'admin']) expect([who, await status(get(who, `/files/${file}`))]).toEqual([who, 200]);
    // The teacher of a subject, and anyone from another school, cannot open it.
    expect(await status(get('mapel', `/files/${file}`))).toBe(404);
    expect(await status(get('adminB', `/files/${file}`))).toBe(404);
    expect(await status(get('studentB', `/files/${file}`))).toBe(404);
    const reads = await db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.count({ where: { action: 'file.read', targetId: file } }));
    // The student, the teacher and the administrator read what the guardian uploaded; the uploader's own reads are not logged.
    expect(reads).toBe(3);
    expect(await status(upload('guardian', 'LEAVE_NOTE', 'surat.exe'))).toBe(400);
    // Withdrawing the notice removes the note with it, so nothing sensitive is left behind.
    expect(await status(del('guardian', `/leave-requests/${ids.leave}`))).toBe(200);
    expect(await status(get('guardian', `/files/${file}`))).toBe(404);
  });

  it('puts the absences back when staff take an approved notice back', async () => {
    const [ayu] = a.students;
    const day = schoolDay();
    expect(await status(mark('teacher', a.homeroom.id, day, [{ studentId: ayu.id, status: 'ABSENT' }]))).toBe(200);
    ids.leave = await created('guardian', '/leave-requests', notice(ayu.id, 0, 1));
    expect(await status(post('guardian', `/leave-requests/${ids.leave}/cancel`))).toBe(403);
    expect(await status(post('teacher', `/leave-requests/${ids.leave}/cancel`))).toBe(404);
    expect(await status(post('teacher', `/leave-requests/${ids.leave}/review`, { approve: true }))).toBe(200);
    const explained = await data(get('teacher', `/attendance/students/${ayu.id}?from=${day}&to=${day}`));
    expect(explained.marks[0].status).toBe('SICK');

    expect(await status(post('mapel', `/leave-requests/${ids.leave}/cancel`))).toBe(404);
    expect(await status(post('adminB', `/leave-requests/${ids.leave}/cancel`))).toBe(404);
    expect(await data(post('teacher', `/leave-requests/${ids.leave}/cancel`))).toEqual({ cancelled: true, restored: 1 });
    expect(await status(post('teacher', `/leave-requests/${ids.leave}/cancel`))).toBe(404);
    const restored = await data(get('teacher', `/attendance/students/${ayu.id}?from=${day}&to=${day}`));
    expect(restored.marks[0].status).toBe('ABSENT');
    expect(restored.revisions).toEqual([expect.objectContaining({ previousStatus: 'SICK', newStatus: 'ABSENT' })]);

    const cancelled = await data(get('guardian', '/leave-requests?status=CANCELLED'));
    expect(cancelled.map((row: { id: string; status: string }) => [row.id, row.status])).toEqual([[ids.leave, 'CANCELLED']]);
    expect(await data(get('guardian', '/leave-requests?status=APPROVED'))).toEqual([]);
    expect((await data(get('guardian', '/notifications'))).some((row: { title: string }) => row.title.endsWith('dibatalkan'))).toBe(true);
    // A cancelled notice no longer blocks a new one for the same days.
    expect(await status(post('guardian', '/leave-requests', notice(ayu.id, 0, 1)))).toBe(201);
  });

  it('keeps what a mark said before it was corrected, for staff only', async () => {
    const [, budi] = a.students;
    const day = schoolDay(-1);
    expect(await status(mark('teacher', a.homeroom.id, day, [{ studentId: budi.id, status: 'PRESENT' }]))).toBe(200);
    expect(await status(mark('teacher', a.homeroom.id, day, [{ studentId: budi.id, status: 'LATE', note: 'Macet' }]))).toBe(200);
    expect(await status(mark('admin', a.homeroom.id, day, [{ studentId: budi.id, status: 'SICK' }]))).toBe(200);
    const history = await data(get('teacher', `/attendance/students/${budi.id}?from=${day}&to=${day}`));
    expect(history.revisions.map((row: { previousStatus: string; newStatus: string }) => [row.previousStatus, row.newStatus]).sort()).toEqual([
      ['LATE', 'SICK'],
      ['PRESENT', 'LATE'],
    ]);
    expect(history.revisions[0].changedBy).toEqual(expect.any(String));
    const family = await data(get('guardian', `/attendance/students/${a.students[0].id}?from=${day}&to=${day}`));
    expect(family).not.toHaveProperty('revisions');
  });
});

describe('canteen stock', () => {
  it('counts portions down, refuses the last one twice and gives them back on cancellation', async () => {
    const limited = await created('admin', '/canteen-items', { name: 'Nasi uduk', price: 8000, stock: 2 });
    const unlimited = await created('admin', '/canteen-items', { name: 'Air mineral', price: 3000 });
    const stock = async () => (await data(get('admin', '/canteen-items'))).find((row: { id: string }) => row.id === limited).stock;
    expect((await data(get('admin', '/canteen-items'))).find((row: { id: string }) => row.id === unlimited).stock).toBeNull();

    expect(await status(post('student', '/canteen-orders', { items: [{ itemId: limited, quantity: 3 }] }))).toBe(409);
    expect(await stock()).toBe(2);
    // A refused order leaves no partial change behind, even for menus listed before the short one.
    expect(await status(post('student', '/canteen-orders', { items: [{ itemId: unlimited, quantity: 1 }, { itemId: limited, quantity: 3 }] }))).toBe(409);
    expect(await stock()).toBe(2);

    const order = await created('student', '/canteen-orders', { items: [{ itemId: limited, quantity: 2 }, { itemId: unlimited, quantity: 4 }] });
    expect(await stock()).toBe(0);
    expect(await status(post('teacher', '/canteen-orders', { items: [{ itemId: limited, quantity: 1 }] }))).toBe(409);
    expect(await status(post('student', `/canteen-orders/${order}/cancel`))).toBe(200);
    expect(await stock()).toBe(2);
    expect(await status(post('student', `/canteen-orders/${order}/cancel`))).toBe(404);
    expect(await stock()).toBe(2);

    // The administrator cancelling also gives the portions back; completed orders keep them.
    const second = await created('teacher', '/canteen-orders', { items: [{ itemId: limited, quantity: 1 }] });
    expect(await stock()).toBe(1);
    expect(await status(post('admin', `/canteen-orders/${second}/status`, { status: 'CANCELLED' }))).toBe(200);
    expect(await stock()).toBe(2);
    const third = await created('teacher', '/canteen-orders', { items: [{ itemId: limited, quantity: 1 }] });
    await post('admin', `/canteen-orders/${third}/status`, { status: 'READY' });
    await post('admin', `/canteen-orders/${third}/status`, { status: 'COMPLETED' });
    expect(await stock()).toBe(1);

    expect(await status(put('admin', `/canteen-items/${limited}`, { name: 'Nasi uduk', price: 8000, available: true, stock: -1 }))).toBe(400);
    expect(await data(put('admin', `/canteen-items/${limited}`, { name: 'Nasi uduk', price: 8000, available: true, stock: null }))).toMatchObject({ stock: null });
    // Another school sees neither the menu nor its stock.
    expect(await data(get('adminB', '/canteen-items'))).toEqual([]);
    expect(await status(post('studentB', '/canteen-orders', { items: [{ itemId: limited, quantity: 1 }] }))).toBe(409);
  });
});

describe('exam scores into the grade book', () => {
  let examId: string;
  let token: string;
  let questionId: string;
  const grade = async () => {
    const leger = await data(get('admin', `/grades/leger?classId=${a.homeroom.id}&semester=1`));
    return leger.rows.find((row: { fullName: string }) => row.fullName === 'Ayu').subjects[ids.subject].MIDTERM;
  };

  it('copies the finished scores once the exam is over, and never replaces a different grade unasked', async () => {
    [questionId] = (await paper('mapel', ids.subject, [{ kind: 'CHOICE', prompt: 'Pilih', optionA: 'a', optionB: 'b', optionC: 'c', optionD: 'd', answer: 'B' }])).questionIds;
    const exam = await post('mapel', '/exams', {
      title: 'UTS Matematika', kind: 'MIDTERM', semester: 1, subjectId: ids.subject, classId: a.homeroom.id, date: schoolDay(), startTime: '00:00', endTime: '23:59', questionIds: [questionId],
    });
    ({ id: examId, token } = exam.body.data);
    await post('student', `/exams/${examId}/open`, { token });
    expect([200, 201]).toContain(await status(post('student', `/exams/${examId}/submit`, { token, answers: { [questionId]: 'B' } })));

    const body = {};
    const done = (replaced: number) => ({ written: 1, waiting: 0, replaced, component: 'MIDTERM', semester: 1 });
    expect(await status(post('mapel', `/exams/${examId}/to-grades`, body))).toBe(409);
    await db.run({ schoolId: a.schoolId }, (tx) => tx.exam.updateMany({ where: { id: examId }, data: { date: new Date(schoolDay(-1)) } }));

    expect(await status(post('student', `/exams/${examId}/to-grades`, body))).toBe(403);
    expect(await status(post('teacher', `/exams/${examId}/to-grades`, body))).toBe(404);
    expect(await status(post('adminB', `/exams/${examId}/to-grades`, body))).toBe(404);
    // The column comes from the exam's kind and semester; the caller cannot pick another one.
    expect(await status(post('mapel', `/exams/${examId}/to-grades`, { component: 'FINAL' }))).toBe(400);
    expect(await data(post('mapel', `/exams/${examId}/to-grades`, body))).toEqual(done(0));
    expect(await grade()).toBe(100);
    // The same scores again change nothing and are not a conflict.
    expect(await data(post('mapel', `/exams/${examId}/to-grades`, body))).toEqual(done(0));

    const entered = { classId: a.homeroom.id, studentId: a.students[0].id, subjectId: ids.subject, semester: 1, component: 'MIDTERM', score: 80 };
    expect(await status(put('admin', '/grades', entered))).toBe(200);
    expect(await status(post('mapel', `/exams/${examId}/to-grades`, body))).toBe(409);
    expect(await grade()).toBe(80);
    expect(await data(post('mapel', `/exams/${examId}/to-grades`, { ...body, overwrite: true }))).toEqual(done(1));
    expect(await grade()).toBe(100);
  });

  it('refuses an exam without a kind or with a semester other than 1 or 2', async () => {
    const exam = { title: 'Kuis', subjectId: ids.subject, classId: a.homeroom.id, date: schoolDay(), startTime: '00:00', endTime: '23:59', questionIds: [questionId] };
    expect(await status(post('mapel', '/exams', { ...exam, semester: 1 }))).toBe(400);
    expect(await status(post('mapel', '/exams', { ...exam, kind: 'QUIZ', semester: 1 }))).toBe(400);
    expect(await status(post('mapel', '/exams', { ...exam, kind: 'DAILY', semester: 3 }))).toBe(400);
  });

  it('fills the daily column with the average of the semester\'s daily exams that are over', async () => {
    const daily = async (semester: number, answer: string, over = true) => {
      const created = (await post('mapel', '/exams', {
        title: 'Ulangan Harian', kind: 'DAILY', semester, subjectId: ids.subject, classId: a.homeroom.id, date: schoolDay(), startTime: '00:00', endTime: '23:59', questionIds: [questionId],
      })).body.data;
      await post('student', `/exams/${created.id}/open`, { token: created.token });
      await post('student', `/exams/${created.id}/submit`, { token: created.token, answers: { [questionId]: answer } });
      if (over) await db.run({ schoolId: a.schoolId }, (tx) => tx.exam.updateMany({ where: { id: created.id }, data: { date: new Date(schoolDay(-1)) } }));
      return created.id as string;
    };
    const first = await daily(1, 'B');
    await daily(1, 'A');
    // Not counted: a daily exam of the other semester, and one that is still running.
    await daily(2, 'A');
    await daily(1, 'A', false);
    const result = await data(post('mapel', `/exams/${first}/to-grades`, {}));
    expect(result).toEqual({ written: 1, waiting: 0, replaced: 0, component: 'DAILY', semester: 1 });
    const leger = await data(get('admin', `/grades/leger?classId=${a.homeroom.id}&semester=1`));
    const ayu = leger.rows.find((row: { fullName: string }) => row.fullName === 'Ayu').subjects[ids.subject];
    expect([ayu.DAILY, ayu.MIDTERM]).toEqual([50, 100]);
  });
});

describe('attendance on the report card', () => {
  it('counts the daily roll call per semester once the second semester start is known', async () => {
    const [ayu] = a.students;
    const [year] = await data(get('admin', '/academic-years'));
    expect(year.secondSemesterStart).toBeNull();
    const card = (semester: number, who = 'guardian') => get(who, `/report-cards?studentId=${ayu.id}&academicYearId=${year.id}&semester=${semester}`);
    expect((await data(card(1))).attendance).toBeNull();

    expect(await status(put('teacher', `/academic-years/${year.id}/semester`, { secondSemesterStart: schoolDay(-50) }))).toBe(403);
    expect(await status(put('adminB', `/academic-years/${year.id}/semester`, { secondSemesterStart: schoolDay(-50) }))).toBe(404);
    expect(await status(put('admin', `/academic-years/${year.id}/semester`, { secondSemesterStart: schoolDay(-200) }))).toBe(400);
    expect(await status(put('admin', `/academic-years/${year.id}/semester`, { secondSemesterStart: schoolDay(200) }))).toBe(400);
    expect(await status(put('admin', `/academic-years/${year.id}/semester`, { secondSemesterStart: schoolDay(-50) }))).toBe(200);

    // Marks from the earlier tests stay in semester 2, so the figures are counted relative to them.
    const base = (await data(card(2))).attendance;
    expect((await data(card(1))).attendance.total).toBe(0);
    expect(await status(mark('admin', a.homeroom.id, schoolDay(-55), [{ studentId: ayu.id, status: 'PRESENT' }]))).toBe(200);
    expect(await status(mark('admin', a.homeroom.id, schoolDay(-10), [{ studentId: ayu.id, status: 'ABSENT' }]))).toBe(200);
    expect((await data(card(1))).attendance).toMatchObject({ total: 1, rate: 100, counts: { PRESENT: 1, ABSENT: 0 } });
    expect((await data(card(2))).attendance.counts).toMatchObject({ PRESENT: base.counts.PRESENT, ABSENT: base.counts.ABSENT + 1 });
    // The day semester 2 begins belongs to semester 2.
    expect(await status(mark('admin', a.homeroom.id, schoolDay(-50), [{ studentId: ayu.id, status: 'LATE' }]))).toBe(200);
    expect((await data(card(1))).attendance.total).toBe(1);
    expect((await data(card(2))).attendance.total).toBe(base.total + 2);
    expect((await data(put('admin', `/academic-years/${year.id}/semester`, { secondSemesterStart: null }))).saved).toBe(true);
    expect((await data(card(1))).attendance).toBeNull();
    expect(await status(card(1, 'adminB'))).toBe(404);
  });
});

describe('isolation between schools', () => {
  it('is enforced by the database for the new table as well', async () => {
    const own = await db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceRevision.count());
    expect(own).toBeGreaterThan(0);
    expect(await db.global.attendanceRevision.count()).toBe(0);
    expect(await db.run({ schoolId: b.schoolId }, (tx) => tx.attendanceRevision.count())).toBe(0);
    const [revision] = await db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceRevision.findMany({ take: 1 }));
    // Corrections are kept: they cannot be changed or erased, nor written under another school.
    await expect(db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceRevision.deleteMany({ where: { schoolId: a.schoolId } }))).rejects.toThrow();
    await expect(db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceRevision.updateMany({ where: { schoolId: a.schoolId }, data: { newStatus: 'PRESENT' } }))).rejects.toThrow();
    await expect(
      db.run({ schoolId: b.schoolId }, (tx) =>
        tx.attendanceRevision.create({
          data: {
            schoolId: b.schoolId, markId: revision.markId, previousStatus: 'PRESENT', newStatus: 'ABSENT', changedByUserId: revision.changedByUserId,
          },
        }),
      ),
    ).rejects.toThrow();
    // A notice cannot point at another school's file.
    const foreignFile = (await upload('adminB', 'LEAVE_NOTE')).body.data.id as string;
    expect(await status(post('admin', '/leave-requests', { studentId: a.students[1].id, kind: 'SICK', startDate: schoolDay(20), endDate: schoolDay(20), reason: 'x', fileId: foreignFile }))).toBe(404);
  });
});
