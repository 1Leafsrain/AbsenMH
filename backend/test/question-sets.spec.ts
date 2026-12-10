// The question bank: the subject menu each member sees, question papers written like a form, saving a whole paper
// (edit, add, remove, reorder), what an exam protects, and who may do what. Two schools, QA and QB.
import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { MAX_PAPER_QUESTIONS } from '../src/modules/question-sets.controller.js';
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
const subjects: Record<string, string> = {};

const server = () => app.getHttpServer();
const get = (who: string, url: string) => request(server()).get(`/v1${url}`).set('Cookie', cookies[who]);
const send = (method: 'post' | 'put' | 'delete', who: string, url: string, body?: object) =>
  request(server())[method](`/v1${url}`).set('Origin', ORIGIN).set('Cookie', cookies[who]).send(body);
const status = async (call: request.Test) => (await call).status;
async function data(call: request.Test, expected = 200) {
  const response = await call;
  expect([response.status, response.body.error?.message]).toEqual([expected, undefined]);
  return response.body.data;
}
const login = (email: string) => request(server()).post('/v1/auth/login').set('Origin', ORIGIN).send({ email, password });
async function signIn(who: string, email: string) {
  const response = await login(email);
  expect([email, response.status]).toEqual([email, 200]);
  cookies[who] = (response.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
}

const choice = (prompt: string, answer = 'A') => ({ kind: 'CHOICE', prompt, optionA: 'satu', optionB: 'dua', optionC: 'tiga', optionD: 'empat', answer });
const essay = (prompt: string) => ({ kind: 'ESSAY', prompt });
type Question = { id: string; kind: string; prompt: string; answer: string | null; inExams: number };
const paperOf = async (who: string, paperId: string) => (await data(get(who, `/question-sets/${paperId}`))) as { gradeLevel: number; title: string; questions: Question[] };
const menuOf = async (who: string) => (await data(get(who, '/question-sets/subjects'))) as { id: string; name: string; papers: number; questions: number }[];

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  db = app.get(Db);
  a = (await seedSchool(db, { code: 'QA', name: 'Sekolah QA', domain: 'qa.test', password, students: ['Ani'] }))!;
  b = (await seedSchool(db, { code: 'QB', name: 'Sekolah QB', domain: 'qb.test', password, students: ['Budi'] }))!;
  for (const [who, email] of Object.entries({ admin: 'admin@qa.test', teacher: 'guru@qa.test', student: 'siswa@qa.test', guardian: 'ortu@qa.test', adminB: 'admin@qb.test' })) {
    await signIn(who, email);
  }
  // Mathematics and Indonesian in school QA, Physics in QB. The teacher only has Mathematics on the timetable.
  for (const [key, who, code, name] of [['math', 'admin', 'MTK', 'Matematika'], ['indo', 'admin', 'BIN', 'Bahasa Indonesia'], ['physics', 'adminB', 'FIS', 'Fisika']]) {
    subjects[key] = (await data(send('post', who, '/subjects', { code, name }), 201)).id;
  }
  await data(send('post', 'admin', '/lessons', { classId: a.homeroom.id, subjectId: subjects.math, teacherId: a.teacher.id, weekday: 1, startTime: '07:00', endTime: '08:00' }), 201);
  // A second Mathematics teacher, who must not see the first one's papers.
  const second = await data(send('post', 'admin', '/teachers', { employeeNumber: 'Q-2', fullName: 'Guru Kedua', account: { email: 'guru2@qa.test', password } }), 201);
  await data(send('post', 'admin', '/lessons', { classId: a.other.id, subjectId: subjects.math, teacherId: second.id, weekday: 2, startTime: '07:00', endTime: '08:00' }), 201);
  await signIn('teacher2', 'guru2@qa.test');
});

afterAll(async () => {
  await app?.close();
});

describe('the subject menu', () => {
  it('lists every subject for administrators and only timetable subjects for a teacher, to staff only', async () => {
    expect((await menuOf('admin')).map((row) => row.name)).toEqual(['Bahasa Indonesia', 'Matematika']);
    expect(await menuOf('teacher')).toEqual([{ id: subjects.math, code: 'MTK', name: 'Matematika', papers: 0, questions: 0 }]);
    expect((await menuOf('adminB')).map((row) => row.name)).toEqual(['Fisika']);
    for (const who of ['student', 'guardian']) expect(await status(get(who, '/question-sets/subjects'))).toBe(403);
  });
});

describe('writing a paper', () => {
  let paperId: string;

  it('saves the paper and its questions in the order written, for a subject the teacher teaches', async () => {
    const made = await data(
      send('post', 'teacher', '/question-sets', {
        subjectId: subjects.math, gradeLevel: 10, kind: 'MIDTERM', title: 'UTS Ganjil', description: 'Kerjakan dengan jujur.',
        questions: [choice('Satu tambah satu?', 'B'), essay('Jelaskan bilangan prima.'), choice('Dua kali dua?', 'D')],
      }),
      201,
    );
    paperId = made.id;
    expect(made).toEqual({ id: paperId, questions: 3 });
    const paper = await paperOf('teacher', paperId);
    expect(paper).toMatchObject({ title: 'UTS Ganjil', kind: 'MIDTERM', gradeLevel: 10, description: 'Kerjakan dengan jujur.', subject: { id: subjects.math, name: 'Matematika' } });
    expect(paper.questions.map((row) => [row.kind, row.prompt, row.answer])).toEqual([
      ['CHOICE', 'Satu tambah satu?', 'B'],
      ['ESSAY', 'Jelaskan bilangan prima.', null],
      ['CHOICE', 'Dua kali dua?', 'D'],
    ]);
    expect((await menuOf('teacher'))[0]).toMatchObject({ papers: 1, questions: 3 });
  });

  it('refuses incomplete questions, empty or oversized papers, and subjects the teacher does not teach', async () => {
    const body = (questions: object[], extra: object = {}) => ({ subjectId: subjects.math, gradeLevel: 10, kind: 'DAILY', title: 'Salah', questions, ...extra });
    const refused = [
      body([{ ...choice('Tanpa kunci'), answer: undefined }]),
      body([{ ...essay('Esai dengan pilihan'), optionA: 'x' }]),
      body([{ kind: 'CHOICE', prompt: 'Pilihan kosong', optionA: 'a', optionB: '', optionC: 'c', optionD: 'd', answer: 'A' }]),
      body([]),
      body(Array.from({ length: MAX_PAPER_QUESTIONS + 1 }, (_, index) => choice(`Soal ${index}`))),
      body([choice('Tingkat salah')], { gradeLevel: 13 }),
      body([choice('Tanpa jenis')], { kind: undefined }),
      body([choice('Jenis salah')], { kind: 'QUIZ' }),
      body([{ ...choice('Soal baru dengan id'), id: a.homeroom.id }]),
    ];
    for (const item of refused) expect(await status(send('post', 'teacher', '/question-sets', item))).toBe(400);
    expect(await status(send('post', 'teacher', '/question-sets', body([choice('Mapel lain')], { subjectId: subjects.indo })))).toBe(403);
    expect(await status(send('post', 'teacher', '/question-sets', body([choice('Sekolah lain')], { subjectId: subjects.physics })))).toBe(404);
    for (const who of ['student', 'guardian']) expect(await status(send('post', who, '/question-sets', body([choice('Bukan guru')])))).toBe(403);
    // The administrator writes for any subject of the school.
    expect(await data(send('post', 'admin', '/question-sets', body([choice('Dari admin')], { subjectId: subjects.indo, title: 'Paket admin' })), 201)).toMatchObject({ questions: 1 });
  });

  it('shows a teacher only their own papers and an administrator every paper with its writer', async () => {
    const mine = await data(get('teacher', `/question-sets?subjectId=${subjects.math}`));
    expect(mine.subject).toEqual({ id: subjects.math, code: 'MTK', name: 'Matematika' });
    expect(mine.papers).toEqual([expect.objectContaining({ id: paperId, title: 'UTS Ganjil', kind: 'MIDTERM', gradeLevel: 10, questions: 3, essays: 1, inExams: false })]);
    expect((await data(get('teacher2', `/question-sets?subjectId=${subjects.math}`))).papers).toEqual([]);
    expect(await status(get('teacher2', `/question-sets/${paperId}`))).toBe(404);
    expect((await data(get('admin', `/question-sets?subjectId=${subjects.math}`))).papers).toEqual([expect.objectContaining({ id: paperId, author: expect.any(String) })]);
    expect(await status(get('teacher', `/question-sets?subjectId=${subjects.indo}`))).toBe(403);
    // Another school sees nothing of it.
    expect(await status(get('adminB', `/question-sets/${paperId}`))).toBe(404);
    expect(await status(get('adminB', `/question-sets?subjectId=${subjects.math}`))).toBe(404);
    expect(await status(send('put', 'adminB', `/question-sets/${paperId}`, { gradeLevel: 10, kind: 'DAILY', title: 'X', questions: [choice('X')] }))).toBe(404);
    expect(await status(send('delete', 'adminB', `/question-sets/${paperId}`))).toBe(404);
    const foreign = await db.run({ schoolId: b.schoolId }, (tx) => tx.questionSet.count({ where: { id: paperId } }));
    expect(foreign).toBe(0);
  });

  it('saves the whole form: corrects, reorders, adds and removes questions, and moves the grade along', async () => {
    const before = await paperOf('teacher', paperId);
    const [first, second, third] = before.questions;
    const saved = await data(
      send('put', 'teacher', `/question-sets/${paperId}`, {
        gradeLevel: 11, kind: 'FINAL', title: 'UTS Ganjil (revisi)',
        questions: [
          { id: third.id, ...choice('Dua kali dua sama dengan?', 'D') },
          { id: first.id, ...choice('Satu tambah satu?', 'B') },
          essay('Soal baru di akhir.'),
        ],
      }),
    );
    expect(saved).toEqual({ id: paperId, questions: 3 });
    const after = await paperOf('teacher', paperId);
    expect(after).toMatchObject({ title: 'UTS Ganjil (revisi)', kind: 'FINAL', gradeLevel: 11 });
    expect(after.questions.map((row) => row.prompt)).toEqual(['Dua kali dua sama dengan?', 'Satu tambah satu?', 'Soal baru di akhir.']);
    expect(after.questions.slice(0, 2).map((row) => row.id)).toEqual([third.id, first.id]);
    const stored = await db.run({ schoolId: a.schoolId }, (tx) =>
      tx.question.findMany({ where: { setId: paperId }, select: { id: true, gradeLevel: true, position: true }, orderBy: { position: 'asc' } }),
    );
    expect(stored.map((row) => [row.position, row.gradeLevel])).toEqual([[1, 11], [2, 11], [3, 11]]);
    expect(stored.some((row) => row.id === second.id)).toBe(false);
    // A question of another paper cannot be pulled in.
    const other = (await data(get('admin', `/question-sets?subjectId=${subjects.indo}`))).papers[0].id;
    const stray = (await paperOf('admin', other)).questions[0].id;
    expect(await status(send('put', 'admin', `/question-sets/${paperId}`, { gradeLevel: 11, kind: 'DAILY', title: 'X', questions: [{ id: stray, ...choice('X') }] }))).toBe(400);
    expect(await status(send('put', 'teacher2', `/question-sets/${paperId}`, { gradeLevel: 11, kind: 'DAILY', title: 'X', questions: [choice('X')] }))).toBe(404);
  });

  it('keeps questions that an exam uses: correctable, but not removable nor turned into an essay', async () => {
    const { questions } = await paperOf('teacher', paperId);
    const exam = await data(
      send('post', 'teacher', '/exams', {
        title: 'UTS', kind: 'MIDTERM', semester: 1, subjectId: subjects.math, classId: a.homeroom.id, date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()), startTime: '00:00', endTime: '23:59',
        questionIds: [questions[0].id],
      }),
      201,
    );
    expect(exam.id).toEqual(expect.any(String));
    expect((await paperOf('teacher', paperId)).questions[0].inExams).toBe(1);
    expect((await data(get('teacher', `/question-sets?subjectId=${subjects.math}`))).papers[0].inExams).toBe(true);

    const keep = questions.slice(1).map((row) => ({ id: row.id, ...(row.kind === 'ESSAY' ? essay(row.prompt) : choice(row.prompt, row.answer ?? 'A')) }));
    const base = { gradeLevel: 11, kind: 'FINAL', title: 'UTS Ganjil (revisi)' };
    expect(await status(send('put', 'teacher', `/question-sets/${paperId}`, { ...base, questions: keep }))).toBe(409);
    expect(await status(send('put', 'teacher', `/question-sets/${paperId}`, { ...base, questions: [{ id: questions[0].id, ...essay('Jadi esai') }, ...keep] }))).toBe(409);
    expect(await status(send('delete', 'teacher', `/question-sets/${paperId}`))).toBe(409);
    await data(send('put', 'teacher', `/question-sets/${paperId}`, { ...base, questions: [{ id: questions[0].id, ...choice('Dua kali dua, diperbaiki', 'D') }, ...keep] }));
    expect((await paperOf('teacher', paperId)).questions[0].prompt).toBe('Dua kali dua, diperbaiki');
  });

  it('deletes an unused paper with its questions, and records every change without the questions', async () => {
    const spare = (await data(send('post', 'teacher', '/question-sets', { subjectId: subjects.math, gradeLevel: 10, kind: 'DAILY', title: 'Coba', questions: [choice('Rahasia kunci')] }), 201)).id;
    expect(await status(send('delete', 'teacher2', `/question-sets/${spare}`))).toBe(404);
    expect(await data(send('delete', 'teacher', `/question-sets/${spare}`))).toEqual({ deleted: true });
    expect(await status(get('teacher', `/question-sets/${spare}`))).toBe(404);
    expect(await db.run({ schoolId: a.schoolId }, (tx) => tx.question.count({ where: { setId: spare } }))).toBe(0);

    const entries = await db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.findMany({ where: { schoolId: a.schoolId, action: { startsWith: 'question_set.' } } }));
    expect(entries.map((entry) => entry.action).sort()).toEqual(['question_set.create', 'question_set.create', 'question_set.create', 'question_set.delete', 'question_set.update', 'question_set.update']);
    expect(JSON.stringify(entries)).not.toContain('Rahasia kunci');
  });
});
