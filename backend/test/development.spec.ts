// Uploads, class and student maintenance, supervised exams, report cards, hand-ins, lending, the public
// admission form, payment proofs, canteen orders, read marks and repeating agenda entries.
import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { occurrences } from '../src/bulletin/recurrence.js';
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
const upload = (who: string, purpose: string, name: string, content: Buffer) =>
  request(server())
    .post(`/v1/files?purpose=${purpose}&name=${encodeURIComponent(name)}`)
    .set('Origin', ORIGIN)
    .set('Cookie', cookies[who])
    .set('Content-Type', 'application/octet-stream')
    .send(content);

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
async function uploaded(who: string, purpose: string, name: string, content: Buffer) {
  const response = await upload(who, purpose, name, content);
  expect([name, response.status, response.body.error?.message]).toEqual([name, 201, undefined]);
  return response.body.data.id as string;
}
const status = async (call: request.Test) => (await call).status;

const PDF = Buffer.from('%PDF-1.4\nsynthetic test document\n');
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const schoolDay = (offset = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(Date.now() + offset * 86_400_000));

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  db = app.get(Db);
  a = (await seedSchool(db, { code: 'DA', name: 'Sekolah DA', domain: 'da.test', password, students: ['Ayu', 'Budi', 'Cici', 'Dodi'] }))!;
  b = (await seedSchool(db, { code: 'DB', name: 'Sekolah DB', domain: 'db.test', password, students: ['Eko', 'Fani'] }))!;
  const people = { admin: 'admin@da.test', teacher: 'guru@da.test', student: 'siswa@da.test', guardian: 'ortu@da.test', adminB: 'admin@db.test', studentB: 'siswa@db.test' };
  for (const [who, email] of Object.entries(people)) {
    const response = await request(server()).post('/v1/auth/login').set('Origin', ORIGIN).send({ email, password });
    expect(response.status).toBe(200);
    cookies[who] = response.headers['set-cookie'][0].split(';')[0];
  }
  ids.subject = await created('admin', '/subjects', { code: 'mtk', name: 'Matematika' });
  ids.subjectB = await created('adminB', '/subjects', { code: 'mtk', name: 'Matematika' });
  await created('admin', '/lessons', { classId: a.homeroom.id, subjectId: ids.subject, teacherId: a.teacher.id, weekday: 1, startTime: '07:00', endTime: '08:30' });
});

afterAll(async () => {
  await app?.close();
});

describe('uploaded files', () => {
  it('accepts only the types a role and purpose allow, judged by content and name', async () => {
    expect(await status(upload('student', 'ATTACHMENT', 'a.pdf', PDF))).toBe(403);
    expect(await status(upload('teacher', 'STUDENT_PHOTO', 'a.png', PNG))).toBe(403);
    expect(await status(upload('teacher', 'ATTACHMENT', 'page.html', Buffer.from('<script>1</script>')))).toBe(400);
    expect(await status(upload('teacher', 'ATTACHMENT', 'fake.pdf', PNG))).toBe(400);
    expect(await status(upload('teacher', 'ATTACHMENT', 'run.exe', PDF))).toBe(400);
    expect(await status(upload('admin', 'STUDENT_PHOTO', 'photo.pdf', PDF))).toBe(400);
    expect(await status(upload('teacher', 'ATTACHMENT', 'big.pdf', Buffer.concat([PDF, Buffer.alloc(5 * 1024 * 1024)])))).toBe(413);
    expect(await status(request(server()).post('/v1/files?purpose=ATTACHMENT&name=a.pdf').set('Origin', ORIGIN))).toBe(401);
  });

  it('follows the record that holds the file, never crossing schools', async () => {
    const fileId = await uploaded('teacher', 'ATTACHMENT', 'bab-1.pdf', PDF);
    expect(await status(get('student', `/files/${fileId}`))).toBe(404);
    expect(await status(get('adminB', `/files/${fileId}`))).toBe(404);
    const material = { kind: 'MATERIAL', title: 'Bab 1', subjectId: ids.subject, classId: a.homeroom.id, fileId };
    ids.material = await created('teacher', '/materials', material);
    for (const who of ['student', 'guardian', 'admin']) {
      const response = await get(who, `/files/${fileId}`);
      expect([who, response.status, response.headers['content-type']]).toEqual([who, 200, 'application/pdf']);
      expect(response.headers['content-disposition']).toContain('attachment');
    }
    for (const who of ['adminB', 'studentB']) expect([who, await status(get(who, `/files/${fileId}`))]).toEqual([who, 404]);
    const foreign = { kind: 'MODULE', title: 'Curian', subjectId: ids.subjectB, fileId };
    expect(await status(post('adminB', '/materials', foreign))).toBe(404);
    expect(await status(post('adminB', '/announcements', { title: 'x', body: 'y', attachmentFileId: fileId }))).toBe(404);
    expect(await status(del('teacher', `/materials/${ids.material}`))).toBe(200);
    expect(await status(get('admin', `/files/${fileId}`))).toBe(404);
  });

  it('keeps announcement images to images and releases them with the announcement', async () => {
    const document = await uploaded('admin', 'ATTACHMENT', 'surat.pdf', PDF);
    const picture = await uploaded('admin', 'ATTACHMENT', 'poster.png', PNG);
    const body = { title: 'Rapat', body: 'Terlampir.', audience: 'TEACHER' };
    expect(await status(post('admin', '/announcements', { ...body, imageFileId: document }))).toBe(400);
    const announcement = await created('admin', '/announcements', { ...body, imageFileId: picture, attachmentFileId: document });
    expect(await status(get('teacher', `/files/${picture}`))).toBe(200);
    expect(await status(get('student', `/files/${picture}`))).toBe(404);
    expect(await status(del('admin', `/announcements/${announcement}`))).toBe(200);
    expect(await status(get('admin', `/files/${picture}`))).toBe(404);
  });

  it('attaches a photo to a student of the same school only', async () => {
    const photo = await uploaded('admin', 'STUDENT_PHOTO', 'ayu.png', PNG);
    expect(await status(put('adminB', `/students/${b.students[0].id}/photo`, { fileId: photo }))).toBe(404);
    expect(await status(put('adminB', `/students/${a.students[0].id}/photo`, { fileId: null }))).toBe(404);
    expect(await status(put('admin', `/students/${a.students[0].id}/photo`, { fileId: photo }))).toBe(200);
    for (const who of ['teacher', 'student', 'guardian']) expect([who, await status(get(who, `/files/${photo}`))]).toEqual([who, 200]);
    expect(await status(get('studentB', `/files/${photo}`))).toBe(404);
  });
});

describe('classes and student import', () => {
  it('edits classes, assigns majors, and deletes only unused ones', async () => {
    const major = await created('admin', '/majors', { code: 'rpl', name: 'Rekayasa Perangkat Lunak' });
    const majorB = await created('adminB', '/majors', { code: 'rpl', name: 'Rekayasa' });
    const body = { name: '10-A', gradeLevel: 10, homeroomTeacherId: a.teacher.id, majorId: major };
    expect((await put('admin', `/classes/${a.homeroom.id}`, body)).body.data.major.code).toBe('RPL');
    expect(await status(put('admin', `/classes/${a.homeroom.id}`, { ...body, majorId: majorB }))).toBe(400);
    expect(await status(put('adminB', `/classes/${a.homeroom.id}`, { name: 'x', gradeLevel: 10 }))).toBe(404);
    expect(await status(put('teacher', `/classes/${a.homeroom.id}`, body))).toBe(403);
    expect(await status(del('admin', `/classes/${a.homeroom.id}`))).toBe(409);
    expect(await status(del('admin', `/majors/${major}`))).toBe(409);
    const spare = await created('admin', '/classes', { academicYearId: a.year.id, name: '12-Z', gradeLevel: 12 });
    expect(await status(del('adminB', `/classes/${spare}`))).toBe(404);
    expect(await status(del('admin', `/classes/${spare}`))).toBe(200);
  });

  it('imports all rows or none', async () => {
    const bad = await post('admin', '/students/import', {
      rows: [
        { studentNumber: 'N-1', fullName: 'Satu' },
        { studentNumber: 'N-1', fullName: 'Dua', birthDate: '31-12-2010' },
        { studentNumber: 'S-001', fullName: '', className: 'Tidak Ada' },
      ],
    });
    expect(bad.status).toBe(400);
    expect(bad.body.error.details.length).toBe(5);
    expect((await get('admin', '/students?q=N-1')).body.data).toEqual([]);
    const rows = [{ studentNumber: 'N-1', fullName: 'Satu', birthDate: '2010-12-31', className: '10-b' }, { studentNumber: 'N-2', fullName: 'Dua' }];
    expect(await status(post('teacher', '/students/import', { rows }))).toBe(403);
    expect((await post('admin', '/students/import', { rows })).body.data.created).toBe(2);
    const [imported] = (await get('admin', '/students?q=N-1')).body.data;
    expect(imported.currentClass.name).toBe('10-B');
    expect((await get('adminB', '/students?q=N-1')).body.data).toEqual([]);
  });
});

describe('supervised exams with essays', () => {
  let examId: string;
  let token: string;
  let choice: string;
  let essay: string;
  const window = () => ({ kind: 'MIDTERM', semester: 1, subjectId: ids.subject, classId: a.homeroom.id, date: schoolDay(), startTime: '00:00', endTime: '23:59' });

  it('saves the draft, restores it and shows the supervisor what happens', async () => {
    const choiceQuestion = { kind: 'CHOICE', prompt: 'Pilih', optionA: 'a', optionB: 'b', optionC: 'c', optionD: 'd', answer: 'B' };
    const base = { subjectId: ids.subject, gradeLevel: 10, kind: 'DAILY', title: 'UTS' };
    expect(await status(post('teacher', '/question-sets', { ...base, questions: [{ kind: 'ESSAY', prompt: 'Jelaskan', answer: 'A' }] }))).toBe(400);
    [choice, essay] = (await paper('teacher', ids.subject, [choiceQuestion, { kind: 'ESSAY', prompt: 'Jelaskan' }])).questionIds;
    const response = await post('teacher', '/exams', { title: 'UTS', ...window(), questionIds: [choice, essay] });
    ({ id: examId, token } = response.body.data);
    const opened = (await post('student', `/exams/${examId}/open`, { token })).body.data;
    expect(opened.questions.map((row: { kind: string }) => row.kind)).toEqual(['CHOICE', 'ESSAY']);
    expect(JSON.stringify(opened)).not.toContain('answer');
    const answers = { [choice]: 'B', [essay]: 'Karena begitu.' };
    expect(await status(post('student', `/exams/${examId}/save`, { token, answers, leaves: 2 }))).toBe(200);
    expect((await post('student', `/exams/${examId}/open`, { token })).body.data.draft).toEqual(answers);
    const monitor = (await get('teacher', `/exams/${examId}/monitor`)).body.data;
    expect(monitor.rows.find((row: { fullName: string }) => row.fullName === 'Ayu')).toMatchObject({ status: 'WORKING', answered: 2, leaveCount: 2 });
    expect(await status(get('adminB', `/exams/${examId}/monitor`))).toBe(404);
    expect(await status(get('student', `/exams/${examId}/monitor`))).toBe(403);
    expect(await status(post('studentB', `/exams/${examId}/save`, { token, answers }))).toBe(404);
    expect(await status(del('teacher', `/exams/${examId}`))).toBe(409);
    expect(await status(post('teacher', `/exams/${examId}/collect`))).toBe(409);
  });

  it('gives a final score only after the essays are marked', async () => {
    const answers = { [choice]: 'B', [essay]: 'Karena begitu.' };
    const sent = (await post('student', `/exams/${examId}/submit`, { token, answers })).body.data;
    expect(sent).toEqual({ score: null, correct: 1, total: 2, essaysWaiting: 1 });
    const [row] = (await get('teacher', `/exams/${examId}/essays`)).body.data.rows;
    const mark = { attemptId: row.attemptId, questionId: essay, score: 70 };
    expect(await status(put('adminB', `/exams/${examId}/essay-scores`, mark))).toBe(404);
    expect(await status(put('student', `/exams/${examId}/essay-scores`, mark))).toBe(403);
    expect(await status(put('teacher', `/exams/${examId}/essay-scores`, { ...mark, questionId: choice }))).toBe(404);
    expect(await status(put('teacher', `/exams/${examId}/essay-scores`, mark))).toBe(200);
    const listed = (await get('student', '/exams')).body.data.find((exam: { id: string }) => exam.id === examId);
    expect(listed.result).toEqual({ score: 85, correct: 1, total: 2, essaysWaiting: 0 });
  });

  it('collects the draft of a student who never submitted, once the exam is over', async () => {
    const response = await post('teacher', '/exams', { title: 'Susulan', ...window(), questionIds: [choice] });
    const second = response.body.data;
    await post('student', `/exams/${second.id}/open`, { token: second.token });
    await post('student', `/exams/${second.id}/save`, { token: second.token, answers: { [choice]: 'B' } });
    // The window is moved into the past directly; the API refuses to change an opened exam.
    await db.run({ schoolId: a.schoolId }, (tx) => tx.exam.updateMany({ where: { id: second.id }, data: { date: new Date(schoolDay(-1)) } }));
    expect(await status(post('adminB', `/exams/${second.id}/collect`))).toBe(404);
    expect((await post('teacher', `/exams/${second.id}/collect`)).body.data.collected).toBe(1);
    const rows = (await get('teacher', `/exams/${second.id}/results`)).body.data.rows;
    expect(rows.find((row: { fullName: string }) => row.fullName === 'Ayu')).toMatchObject({ score: 100, collected: true });
  });
});

describe('weighted grades and report cards', () => {
  it('applies the school weights', async () => {
    expect(await status(put('admin', '/settings/grading', { weightAssignment: 10, weightDaily: 10, weightMidterm: 30, weightFinal: 30 }))).toBe(400);
    // All four weights or none: the three of the old grade book are no longer enough.
    expect(await status(put('admin', '/settings/grading', { weightAssignment: 20, weightMidterm: 30, weightFinal: 50 }))).toBe(400);
    expect(await status(put('teacher', '/settings/grading', {}))).toBe(403);
    expect(await status(put('admin', '/settings/grading', { weightAssignment: 10, weightDaily: 10, weightMidterm: 30, weightFinal: 50, passingScore: 80 }))).toBe(200);
    expect((await get('admin', '/settings/grading')).body.data.weightDaily).toBe(10);
    expect((await get('adminB', '/settings/grading')).body.data.weightFinal).toBeNull();
    const grade = { classId: a.homeroom.id, studentId: a.students[0].id, subjectId: ids.subject, semester: 1 };
    await put('teacher', '/grades', { ...grade, component: 'MIDTERM', score: 60 });
    await put('teacher', '/grades', { ...grade, component: 'FINAL', score: 100 });
    const leger = (await get('teacher', `/grades/leger?classId=${a.homeroom.id}&semester=1`)).body.data;
    expect(leger.rows[0].subjects[ids.subject].average).toBe(85);
  });

  it('builds a report card for those allowed to see the student', async () => {
    const query = `/report-cards?studentId=${a.students[0].id}&academicYearId=${a.year.id}&semester=1`;
    const note = { studentId: a.students[0].id, academicYearId: a.year.id, semester: 1, note: 'Pertahankan.' };
    expect(await status(put('student', '/report-cards/note', note))).toBe(403);
    expect(await status(put('adminB', '/report-cards/note', note))).toBe(404);
    expect(await status(put('teacher', '/report-cards/note', note))).toBe(200);
    for (const who of ['admin', 'teacher', 'student', 'guardian']) {
      const card = (await get(who, query)).body.data;
      expect([who, card.note, card.subjects[0].average, card.subjects[0].predicate, card.subjects[0].passed]).toEqual([who, 'Pertahankan.', 85, 'B', true]);
    }
    for (const who of ['adminB', 'studentB']) expect([who, await status(get(who, query))]).toEqual([who, 404]);
    const other = `/report-cards?studentId=${a.students[1].id}&academicYearId=${a.year.id}&semester=1`;
    expect(await status(get('student', other))).toBe(404);
  });
});

describe('handing in assignments', () => {
  it('moves from student to author and stops changing once graded', async () => {
    const assignment = await created('teacher', '/materials', { kind: 'ASSIGNMENT', title: 'Laporan', subjectId: ids.subject, classId: a.homeroom.id, dueDate: schoolDay(1) });
    const fileId = await uploaded('student', 'SUBMISSION', 'laporan.pdf', PDF);
    expect(await status(put('student', `/materials/${assignment}/submission`, {}))).toBe(400);
    expect(await status(put('studentB', `/materials/${assignment}/submission`, { text: 'x' }))).toBe(404);
    expect(await status(put('student', `/materials/${assignment}/submission`, { text: 'Selesai', fileId }))).toBe(200);
    expect(await status(get('adminB', `/materials/${assignment}/submissions`))).toBe(404);
    expect(await status(get('adminB', `/files/${fileId}`))).toBe(404);
    for (const who of ['teacher', 'guardian']) expect([who, await status(get(who, `/files/${fileId}`))]).toEqual([who, 200]);
    const [row] = (await get('teacher', `/materials/${assignment}/submissions`)).body.data.rows;
    expect(row.submission).toMatchObject({ text: 'Selesai', late: false });
    expect(await status(post('adminB', `/submissions/${row.submission.id}/grade`, { score: 10 }))).toBe(404);
    expect(await status(post('student', `/submissions/${row.submission.id}/grade`, { score: 100 }))).toBe(403);
    expect(await status(post('teacher', `/submissions/${row.submission.id}/grade`, { score: 90, feedback: 'Baik' }))).toBe(200);
    expect(await status(put('student', `/materials/${assignment}/submission`, { text: 'Ganti' }))).toBe(409);
    expect((await get('guardian', '/submissions')).body.data[0]).toMatchObject({ score: 90, title: 'Laporan' });
    expect((await get('studentB', '/submissions')).body.data).toEqual([]);
    expect(await status(del('teacher', `/materials/${assignment}`))).toBe(409);
  });
});

describe('book lending', () => {
  it('never lends more copies than there are', async () => {
    const book = await created('admin', '/books', { title: 'Atlas', copies: 1 });
    expect(await status(post('studentB', `/books/${book}/borrow`))).toBe(404);
    expect(await status(post('adminB', `/books/${book}/lend`, { studentId: b.students[0].id, dueDate: schoolDay(7) }))).toBe(404);
    const loan = await created('student', `/books/${book}/borrow`, {});
    expect(await status(post('student', `/books/${book}/borrow`))).toBe(409);
    expect(await status(post('adminB', `/book-loans/${loan}/approve`, { dueDate: schoolDay(7) }))).toBe(404);
    expect(await status(post('admin', `/book-loans/${loan}/approve`, { dueDate: schoolDay(-1) }))).toBe(400);
    expect(await status(post('admin', `/book-loans/${loan}/approve`, { dueDate: schoolDay(1) }))).toBe(200);
    expect(await status(post('admin', `/books/${book}/lend`, { studentId: a.students[1].id, dueDate: schoolDay(7) }))).toBe(409);
    expect(await status(put('admin', `/books/${book}`, { title: 'Atlas', linkUrl: 'https://contoh.test/atlas' }))).toBe(409);
    expect((await get('guardian', '/book-loans')).body.data[0]).toMatchObject({ status: 'BORROWED', overdue: false });
    expect((await get('adminB', '/book-loans')).body.data).toEqual([]);
    expect((await get('student', '/books')).body.data[0]).toMatchObject({ available: 0 });
    expect(await status(post('admin', `/book-loans/${loan}/return`))).toBe(200);
    expect((await get('student', '/books')).body.data[0]).toMatchObject({ available: 1, myLoan: null });
  });
});

describe('the public admission form', () => {
  const form = { fullName: 'Calon Daring', birthDate: '2011-02-03', parentName: 'Orang Tua', parentPhone: '0800 1111 2222', consent: true };
  const apply = (code: string, body: object) => request(server()).post(`/v1/public/schools/${code}/applicants`).set('Origin', ORIGIN).send(body);

  it('answers only for schools that opened it and reveals nothing back', async () => {
    expect(await status(request(server()).get('/v1/public/schools/DA/admission'))).toBe(404);
    expect(await status(put('admin', '/settings/admission', { ppdbOpen: true, ppdbNote: 'Gelombang 1' }))).toBe(200);
    expect((await request(server()).get('/v1/public/schools/da/admission')).body.data).toEqual({ schoolName: 'Sekolah DA', note: 'Gelombang 1' });
    expect(await status(apply('DB', form))).toBe(404);
    expect(await status(apply('DA', { ...form, consent: false }))).toBe(400);
    expect(await status(apply('DA', { ...form, status: 'VERIFIED' }))).toBe(400);
    const done = await apply('DA', form);
    expect([done.status, Object.keys(done.body.data)]).toEqual([201, ['registrationNumber']]);
    const listed = (await get('admin', '/applicants')).body.data;
    expect(listed[0]).toMatchObject({ fullName: 'Calon Daring', status: 'REGISTERED', registrationCode: done.body.data.registrationNumber });
    expect((await get('adminB', '/applicants')).body.data).toEqual([]);
    expect(await status(request(server()).post('/v1/public/schools/DA/applicants').send(form))).toBe(403);
  });
});

describe('payment proofs and canteen orders', () => {
  it('lets only an administrator of the school accept a proof', async () => {
    await post('admin', '/bills', { studentId: a.students[0].id, title: 'SPP', amount: 150_000, dueDate: schoolDay(5) });
    const [bill] = (await get('student', '/bills')).body.data;
    const proof = await uploaded('guardian', 'PAYMENT_PROOF', 'transfer.png', PNG);
    expect(await status(post('studentB', `/bills/${bill.id}/confirmations`, { fileId: proof }))).toBe(404);
    expect(await status(post('guardian', `/bills/${bill.id}/confirmations`, { fileId: proof }))).toBe(201);
    expect(await status(post('guardian', `/bills/${bill.id}/confirmations`, { fileId: proof }))).toBe(409);
    expect(await status(get('student', `/files/${proof}`))).toBe(200);
    for (const who of ['teacher', 'adminB', 'studentB']) expect([who, await status(get(who, `/files/${proof}`))]).toEqual([who, 404]);
    const [pending] = (await get('admin', '/bills')).body.data;
    expect(await status(post('adminB', `/payment-confirmations/${pending.confirmation.id}/approve`))).toBe(404);
    expect(await status(post('guardian', `/payment-confirmations/${pending.confirmation.id}/approve`))).toBe(403);
    expect(await status(del('admin', `/bills/${bill.id}`))).toBe(409);
    expect(await status(post('admin', `/payment-confirmations/${pending.confirmation.id}/approve`))).toBe(200);
    expect((await get('student', '/bills')).body.data[0]).toMatchObject({ status: 'PAID', confirmation: { status: 'APPROVED' } });
  });

  it('prices orders from the menu and keeps them inside the school', async () => {
    const item = await created('admin', '/canteen-items', { name: 'Nasi', price: 10_000 });
    expect(await status(post('studentB', '/canteen-orders', { items: [{ itemId: item, quantity: 1 }] }))).toBe(409);
    expect(await status(post('student', '/canteen-orders', { items: [{ itemId: item, quantity: 2, price: 1 }] }))).toBe(400);
    const order = (await post('student', '/canteen-orders', { items: [{ itemId: item, quantity: 2 }] })).body.data;
    expect(order.total).toBe(20_000);
    expect((await get('adminB', '/canteen-orders')).body.data).toEqual([]);
    expect(await status(get('guardian', '/canteen-orders'))).toBe(403);
    expect(await status(post('adminB', `/canteen-orders/${order.id}/status`, { status: 'READY' }))).toBe(404);
    expect(await status(post('student', `/canteen-orders/${order.id}/status`, { status: 'READY' }))).toBe(403);
    expect(await status(post('admin', `/canteen-orders/${order.id}/status`, { status: 'COMPLETED' }))).toBe(404);
    expect(await status(post('admin', `/canteen-orders/${order.id}/status`, { status: 'READY' }))).toBe(200);
    expect(await status(post('student', `/canteen-orders/${order.id}/cancel`))).toBe(404);
  });

  it('remembers what each person has read', async () => {
    const before = (await get('student', '/notifications')).body.data;
    const ready = before.find((row: { href: string }) => row.href === '/m/pesanan-kantin');
    expect(ready.read).toBe(false);
    expect(await status(post('student', '/notifications/read', { keys: [ready.id] }))).toBe(200);
    expect(await status(post('student', '/notifications/read', { keys: [ready.id] }))).toBe(200);
    expect((await get('student', '/notifications')).body.data.find((row: { id: string }) => row.id === ready.id).read).toBe(true);
  });

  it('dates a notification by the school calendar, not by UTC', async () => {
    const announcement = await created('admin', '/announcements', { title: 'Terbit dini hari', body: 'Uji tanggal.' });
    // 20:00 UTC yesterday is 03:00 today in Jakarta.
    await db.run({ schoolId: a.schoolId }, (tx) =>
      tx.announcement.updateMany({ where: { id: announcement }, data: { createdAt: new Date(`${schoolDay(-1)}T20:00:00Z`) } }),
    );
    const notices = (await get('student', '/notifications')).body.data;
    expect(notices.find((row: { id: string }) => row.id === `announcement:${announcement}`).date).toBe(schoolDay(0));
  });
});

describe('row-level security on the new tables', () => {
  it('returns nothing without a school context, although rows exist', async () => {
    const models = [
      'storedFile', 'major', 'examSession', 'essayScore', 'reportNote', 'submission', 'bookLoan', 'paymentConfirmation',
      'canteenOrder', 'canteenOrderItem', 'notificationRead',
    ];
    for (const model of models) {
      const own = await db.run({ schoolId: a.schoolId }, (tx) => (tx as any)[model].count());
      expect([model, own > 0]).toEqual([model, true]);
      expect([model, await (db.global as any)[model].count()]).toEqual([model, 0]);
      const rows: { schoolId: string }[] = await db.run({ schoolId: b.schoolId }, (tx) => (tx as any)[model].findMany({ select: { schoolId: true } }));
      expect([model, rows.every((row) => row.schoolId === b.schoolId)]).toEqual([model, true]);
    }
  });
});

describe('repeating agenda entries', () => {
  it('writes out monthly dates, clamping to the end of short months', () => {
    expect(occurrences({ startDate: '2027-01-31', endDate: '2027-02-01' }, 'MONTHLY', 3)).toEqual([
      { startDate: '2027-01-31', endDate: '2027-02-01' },
      { startDate: '2027-02-28', endDate: '2027-03-01' },
      { startDate: '2027-03-31', endDate: '2027-04-01' },
    ]);
  });

  it('creates a series and removes it as a whole, in its own school only', async () => {
    const entry = { title: 'Upacara', category: 'ACTIVITY', startDate: schoolDay(1), repeat: 'WEEKLY', repeatCount: 3, remindDays: 1 };
    expect(await status(post('admin', '/agenda-events', { ...entry, repeatCount: undefined }))).toBe(400);
    const first = (await post('admin', '/agenda-events', entry)).body.data;
    const series = (await get('student', '/agenda-events')).body.data.filter((row: { seriesId: string }) => row.seriesId === first.seriesId);
    expect(series.map((row: { startDate: string }) => row.startDate)).toEqual([schoolDay(1), schoolDay(8), schoolDay(15)]);
    const mentioned = (await get('student', '/notifications')).body.data.filter((row: { title: string }) => row.title === 'Upacara');
    expect(mentioned).toHaveLength(1);
    expect(await status(del('adminB', `/agenda-events/${first.id}?series=true`))).toBe(404);
    expect(await status(del('admin', `/agenda-events/${first.id}?series=true`))).toBe(200);
    expect((await get('student', '/agenda-events')).body.data.some((row: { title: string }) => row.title === 'Upacara')).toBe(false);
  });
});
