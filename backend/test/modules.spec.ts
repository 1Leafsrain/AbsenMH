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

const server = () => app.getHttpServer();
const send = (method: 'post' | 'put' | 'delete', who: string, url: string, body?: object) => {
  const call = request(server())[method](`/v1${url}`).set('Origin', ORIGIN).set('Cookie', cookies[who]);
  return body ? call.send(body) : call;
};
const get = (who: string, url: string) => request(server()).get(`/v1${url}`).set('Cookie', cookies[who]);
const post = (who: string, url: string, body: object = {}) => send('post', who, url, body);
const put = (who: string, url: string, body: object) => send('put', who, url, body);
const del = (who: string, url: string) => send('delete', who, url);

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

async function signIn(who: string, email: string, secret = password) {
  const response = await request(server()).post('/v1/auth/login').set('Origin', ORIGIN).send({ email, password: secret });
  if (response.status === 200) cookies[who] = response.headers['set-cookie'][0].split(';')[0];
  return response.status;
}

const schoolDay = (offset = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(Date.now() + offset * 86_400_000));

const subjectIds: Record<string, string> = {};
const question = (answer = 'A') => ({
  kind: 'CHOICE', prompt: 'Berapa satu tambah satu?', optionA: 'Dua', optionB: 'Tiga', optionC: 'Empat', optionD: 'Lima', answer,
});

/** A valid body for every plain resource, using the ids of the given school. */
function payloads(school: School, subjectId: string) {
  return {
    majors: { code: 'TKJ', name: 'Teknik Komputer' },
    subjects: { code: 'BIO', name: 'Biologi' },
    lessons: { classId: school.homeroom.id, subjectId, teacherId: school.teacher.id, weekday: 3, startTime: '07:00', endTime: '08:00' },
    materials: { kind: 'MATERIAL', title: 'Bab 1', subjectId, classId: school.homeroom.id },
    'student-records': { studentId: school.students[0].id, kind: 'ACADEMIC', title: 'Catatan', date: schoolDay() },
    applicants: { fullName: 'Calon Siswa' },
    'archive-documents': { title: 'Surat', category: 'Surat keluar', date: schoolDay() },
    books: { title: 'Buku', linkUrl: 'https://contoh.test/buku' },
    'canteen-items': { name: 'Nasi', price: 10000 },
    achievements: { title: 'Juara', holder: 'Tim', date: schoolDay() },
    'school-rules': { position: 1, title: 'Tertib', body: 'Datang tepat waktu.' },
    partnerships: { partnerName: 'PT Contoh', startDate: schoolDay() },
    extracurriculars: { name: 'Pramuka' },
    elections: { title: 'Ketua OSIS', kind: 'CHAIR', startDate: schoolDay(), endDate: schoolDay(3) },
  };
}
const models = [
  'subject', 'lesson', 'material', 'question', 'studentRecord', 'applicant', 'archiveDocument', 'book', 'canteenItem',
  'achievement', 'schoolRule', 'partnership', 'extracurricular', 'election', 'exam', 'examQuestion', 'examAttempt', 'grade',
  'schoolSetting', 'candidate', 'electionVoter', 'counselingTicket', 'extracurricularMember', 'bill',
  'storedFile', 'major', 'examSession', 'essayScore', 'reportNote', 'submission', 'bookLoan', 'paymentConfirmation',
  'canteenOrder', 'canteenOrderItem', 'notificationRead',
] as const;

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  db = app.get(Db);
  a = (await seedSchool(db, { code: 'MA', name: 'Sekolah MA', domain: 'ma.test', password, students: ['Ayu', 'Budi', 'Cici', 'Dodi'] }))!;
  b = (await seedSchool(db, { code: 'MB', name: 'Sekolah MB', domain: 'mb.test', password, students: ['Eko', 'Fani'] }))!;
  for (const [who, email] of Object.entries({
    admin: 'admin@ma.test', teacher: 'guru@ma.test', student: 'siswa@ma.test', guardian: 'ortu@ma.test', adminB: 'admin@mb.test',
  })) {
    expect(await signIn(who, email)).toBe(200);
  }
  subjectIds.a = await created('admin', '/subjects', { code: 'mtk', name: 'Matematika' });
  subjectIds.other = await created('admin', '/subjects', { code: 'ipa', name: 'IPA' });
  subjectIds.b = await created('adminB', '/subjects', { code: 'mtk', name: 'Matematika B' });
  await created('admin', '/lessons', { classId: a.homeroom.id, subjectId: subjectIds.a, teacherId: a.teacher.id, weekday: 1, startTime: '07:00', endTime: '08:30' });
});

afterAll(async () => {
  await app?.close();
});

describe('isolation of every school module', () => {
  it('returns nothing without a school context', async () => {
    for (const model of models) expect([model, await (db.global as any)[model].findMany()]).toEqual([model, []]);
  });

  it('hides each plain record of another school and refuses to change it', async () => {
    for (const [path, body] of Object.entries(payloads(b, subjectIds.b))) {
      const foreign = await created('adminB', `/${path}`, body);
      const listed = (await get('admin', `/${path}`)).body.data.map((row: { id: string }) => row.id);
      expect([path, listed.includes(foreign)]).toEqual([path, false]);
      const replaced = await put('admin', `/${path}/${foreign}`, payloads(a, subjectIds.a)[path as keyof ReturnType<typeof payloads>]);
      expect([path, replaced.status]).toEqual([path, 404]);
      expect([path, (await del('admin', `/${path}/${foreign}`)).status]).toEqual([path, 404]);
    }
  });

  it('refuses references into another school', async () => {
    const own = payloads(a, subjectIds.a);
    for (const body of [
      ['lessons', { ...own.lessons, classId: b.homeroom.id }],
      ['materials', { ...own.materials, subjectId: subjectIds.b }],
      ['student-records', { ...own['student-records'], studentId: b.students[0].id }],
      ['achievements', { ...own.achievements, studentId: b.students[0].id }],
    ] as const) {
      expect([body[0], (await post('admin', `/${body[0]}`, body[1])).status]).toEqual([body[0], 400]);
    }
    expect((await post('admin', '/bills', { studentId: b.students[0].id, title: 'SPP', amount: 1, dueDate: schoolDay() })).status).toBe(404);
  });

  it('lets only administrators write the plain records that are theirs', async () => {
    const own = payloads(a, subjectIds.a);
    for (const [path, body] of Object.entries(own)) {
      if (path === 'materials') continue;
      for (const who of ['teacher', 'student', 'guardian']) expect([path, who, (await post(who, `/${path}`, body)).status]).toEqual([path, who, 403]);
    }
    expect((await get('student', '/question-sets/subjects')).status).toBe(403);
    expect((await get('student', '/applicants')).status).toBe(403);
    expect((await get('teacher', '/archive-documents')).status).toBe(403);
  });
});

describe('teaching', () => {
  it('rejects a schedule clash for the same class or teacher', async () => {
    const clash = { classId: a.other.id, subjectId: subjectIds.other, teacherId: a.teacher.id, weekday: 1, startTime: '08:00', endTime: '09:00' };
    expect((await post('admin', '/lessons', clash)).status).toBe(409);
    expect((await post('admin', '/lessons', { ...clash, startTime: '08:30' })).status).toBe(201);
  });

  it('lets a teacher publish only for what they teach, and shows it to that class', async () => {
    const material = { kind: 'ASSIGNMENT', title: 'Tugas 1', subjectId: subjectIds.a, classId: a.homeroom.id, dueDate: schoolDay(2) };
    const own = await created('teacher', '/materials', material);
    expect((await post('teacher', '/materials', { ...material, classId: a.other.id })).status).toBe(403);
    expect((await post('teacher', '/materials', { ...material, linkUrl: 'javascript:alert(1)' })).status).toBe(400);
    await created('teacher', '/materials', { kind: 'MODULE', title: 'Modul rahasia guru', subjectId: subjectIds.a });
    for (const who of ['student', 'guardian']) {
      const rows = (await get(who, '/materials')).body.data;
      expect(rows.map((row: { id: string }) => row.id)).toContain(own);
      expect(rows.every((row: { kind: string; classId: string }) => row.kind !== 'MODULE' && row.classId === a.homeroom.id)).toBe(true);
    }
  });
});

describe('exams', () => {
  let examId: string;
  let questionIds: string[];
  let paperId: string;
  let token: string;

  beforeAll(async () => {
    ({ paperId, questionIds } = await paper('teacher', subjectIds.a, [question('A'), question('B')]));
    const response = await post('teacher', '/exams', {
      title: 'Ulangan', kind: 'DAILY', semester: 1, subjectId: subjectIds.a, classId: a.homeroom.id, date: schoolDay(), startTime: '00:00', endTime: '23:59', questionIds,
    });
    expect(response.status).toBe(201);
    ({ id: examId, token } = response.body.data);
  });

  it('keeps token and answers away from students and guardians', async () => {
    const [listed] = (await get('student', '/exams')).body.data;
    expect(listed.token).toBeUndefined();
    expect((await get('student', `/exams/${examId}`)).status).toBe(403);
    expect((await get('student', `/exams/${examId}/results`)).status).toBe(403);
    expect((await get('guardian', '/exams')).status).toBe(403);
    expect((await get('adminB', `/exams/${examId}`)).status).toBe(404);
    expect((await post('student', `/exams/${examId}/open`, { token: 'SALAH1' })).status).toBe(400);
    const opened = await post('student', `/exams/${examId}/open`, { token: token.toLowerCase() });
    expect(opened.status).toBe(200);
    expect(JSON.stringify(opened.body)).not.toContain('answer');
  });

  it('scores one submission and then locks the exam', async () => {
    const answers = { [questionIds[0]]: 'A', [questionIds[1]]: 'C' };
    const first = await post('student', `/exams/${examId}/submit`, { token, answers });
    expect(first.body.data).toEqual({ score: 50, correct: 1, total: 2, essaysWaiting: 0 });
    expect((await post('student', `/exams/${examId}/submit`, { token, answers })).status).toBe(409);
    const results = (await get('teacher', `/exams/${examId}/results`)).body.data.rows;
    expect(results.map((row: { fullName: string; score: number | null }) => [row.fullName, row.score])).toEqual([['Ayu', 50], ['Budi', null]]);
    expect((await del('teacher', `/exams/${examId}`)).status).toBe(409);
    // A question in an exam stays in its paper.
    expect((await put('teacher', `/question-sets/${paperId}`, { gradeLevel: 10, kind: 'DAILY', title: 'Paket uji', questions: [{ id: questionIds[1], ...question('B') }] })).status).toBe(409);
    expect((await del('teacher', `/question-sets/${paperId}`)).status).toBe(409);
  });

  it('prints exam cards without the token', async () => {
    expect((await put('admin', '/settings/exam-card', { examCardTitle: 'Kartu Ujian' })).status).toBe(200);
    const cards = await get('student', '/exam-cards');
    expect(cards.body.data.cards.map((card: { fullName: string }) => card.fullName)).toEqual(['Ayu']);
    expect(cards.body.data.settings.examCardTitle).toBe('Kartu Ujian');
    expect(JSON.stringify(cards.body)).not.toContain(token);
    expect((await get('adminB', `/exam-cards?classId=${a.homeroom.id}`)).body.data.cards).toEqual([]);
  });
});

describe('grades', () => {
  it('lets a teacher grade only the own subject and builds the leger', async () => {
    const grade = { classId: a.homeroom.id, studentId: a.students[0].id, subjectId: subjectIds.a, semester: 1, component: 'MIDTERM', score: 80 };
    expect((await put('teacher', '/grades', grade)).status).toBe(200);
    expect((await put('teacher', '/grades', { ...grade, component: 'FINAL', score: 90 })).status).toBe(200);
    expect((await put('teacher', '/grades', { ...grade, subjectId: subjectIds.other })).status).toBe(403);
    expect((await put('teacher', '/grades', { ...grade, studentId: a.students[2].id })).status).toBe(404);
    expect((await put('student', '/grades', grade)).status).toBe(403);
    expect((await put('adminB', '/grades', grade)).status).toBe(404);
    const leger = (await get('teacher', `/grades/leger?classId=${a.homeroom.id}&semester=1`)).body.data;
    expect(leger.rows[0].subjects[subjectIds.a]).toMatchObject({ MIDTERM: 80, FINAL: 90, average: 85 });
    expect((await get('adminB', `/grades/leger?classId=${a.homeroom.id}&semester=1`)).status).toBe(404);
    for (const who of ['student', 'guardian']) {
      const mine = (await get(who, '/grades/mine')).body.data;
      expect(mine.map((row: { fullName: string }) => row.fullName)).toEqual(['Ayu']);
      expect(mine[0].entries[0]).toMatchObject({ subject: 'Matematika', average: 85 });
    }
  });
});

describe('school life', () => {
  it('shows bills only to the student concerned and keeps paid ones', async () => {
    expect((await post('admin', '/bills', { classId: a.homeroom.id, title: 'SPP', amount: 150000, dueDate: schoolDay(5) })).body.data.created).toBe(2);
    const mine = (await get('student', '/bills')).body.data;
    expect(mine).toHaveLength(1);
    expect((await get('guardian', '/bills')).body.data).toHaveLength(1);
    expect((await get('teacher', '/bills')).status).toBe(403);
    expect((await get('adminB', '/bills')).body.data).toEqual([]);
    expect((await post('student', `/bills/${mine[0].id}/pay`)).status).toBe(403);
    expect((await post('adminB', `/bills/${mine[0].id}/pay`)).status).toBe(404);
    expect((await get('student', '/notifications')).body.data.some((item: { href: string }) => item.href === '/m/keuangan')).toBe(true);
    expect((await post('admin', `/bills/${mine[0].id}/pay`, { note: 'Tunai' })).status).toBe(200);
    expect((await del('admin', `/bills/${mine[0].id}`)).status).toBe(404);
  });

  it('accepts one vote per person and hides counts until voting closes', async () => {
    const electionId = await created('admin', '/elections', { title: 'Guru favorit', kind: 'FAVORITE_TEACHER', startDate: schoolDay(), endDate: schoolDay(1) });
    const candidate = await created('admin', `/elections/${electionId}/candidates`, { name: 'Calon 1' });
    expect((await post('guardian', `/elections/${electionId}/vote`, { candidateId: candidate })).status).toBe(403);
    expect((await post('adminB', `/elections/${electionId}/candidates`, { name: 'Penyusup' })).status).toBe(404);
    expect((await post('student', `/elections/${electionId}/vote`, { candidateId: candidate })).status).toBe(200);
    expect((await post('student', `/elections/${electionId}/vote`, { candidateId: candidate })).status).toBe(409);
    const seen = (await get('student', '/elections')).body.data.find((row: { id: string }) => row.id === electionId);
    expect(seen.voted).toBe(true);
    expect(seen.candidates[0].votes).toBeUndefined();
    const running = (await get('admin', '/elections')).body.data.find((row: { id: string }) => row.id === electionId);
    expect(running.candidates[0].votes).toBeUndefined();
    expect((await del('admin', `/elections/${electionId}/candidates/${candidate}`)).status).toBe(409);
    expect((await del('admin', `/elections/${electionId}`)).status).toBe(409);
    const moved = { title: 'Guru favorit', kind: 'FAVORITE_TEACHER', startDate: schoolDay(-2), endDate: schoolDay(-1) };
    expect((await put('admin', `/elections/${electionId}`, moved)).status).toBe(409);

    const over = await created('admin', '/elections', moved);
    await created('admin', `/elections/${over}/candidates`, { name: 'Calon lama' });
    const finished = (await get('student', '/elections')).body.data.find((row: { id: string }) => row.id === over);
    expect(finished.candidates[0].votes).toBe(0);
  });

  it('keeps counseling between the student and the administrators', async () => {
    const ticket = await created('student', '/counseling-tickets', { topic: 'Cerita', message: 'Isi pribadi' });
    expect((await get('teacher', '/counseling-tickets')).status).toBe(403);
    expect((await get('guardian', '/counseling-tickets')).status).toBe(403);
    expect((await get('adminB', '/counseling-tickets')).body.data).toEqual([]);
    expect((await post('adminB', `/counseling-tickets/${ticket}/reply`, { reply: 'x' })).status).toBe(404);
    expect((await post('admin', `/counseling-tickets/${ticket}/reply`, { reply: 'Baik' })).status).toBe(200);
    expect((await get('student', '/counseling-tickets')).body.data[0].reply).toBe('Baik');
    const logs = (await get('admin', '/school/audit-logs')).body.data;
    expect(JSON.stringify(logs)).not.toContain('Isi pribadi');
  });

  it('lets a student join and leave only for themself', async () => {
    const club = await created('admin', '/extracurriculars', { name: 'Futsal' });
    expect((await post('student', `/extracurriculars/${club}/members`, { studentId: a.students[1].id })).status).toBe(201);
    const members = (await get('teacher', `/extracurriculars/${club}/members`)).body.data;
    expect(members.map((row: { fullName: string }) => row.fullName)).toEqual(['Ayu']);
    expect((await get('adminB', `/extracurriculars/${club}/members`)).body.data).toEqual([]);
    expect((await post('adminB', `/extracurriculars/${club}/members`, { studentId: b.students[0].id })).status).toBe(404);
    expect((await del('student', `/extracurriculars/${club}/members/me`)).status).toBe(200);
  });

  it('accepts an applicant as a student once', async () => {
    const applicant = await created('admin', '/applicants', { fullName: 'Gita Baru' });
    expect((await post('adminB', `/applicants/${applicant}/accept`, { studentNumber: 'B-1' })).status).toBe(404);
    expect((await post('admin', `/applicants/${applicant}/accept`, { studentNumber: 'S-100' })).status).toBe(201);
    expect((await post('admin', `/applicants/${applicant}/accept`, { studentNumber: 'S-101' })).status).toBe(404);
    expect((await get('admin', '/students?q=Gita')).body.data).toHaveLength(1);
  });

  it('promotes and graduates students while keeping the history', async () => {
    const move = { studentIds: [a.students[3].id], targetClassId: a.homeroom.id };
    expect((await post('adminB', `/classes/${a.other.id}/promote`, { studentIds: move.studentIds })).status).toBe(404);
    expect((await post('admin', `/classes/${a.other.id}/promote`, { ...move, targetClassId: b.homeroom.id })).status).toBe(404);
    expect((await post('admin', `/classes/${a.other.id}/promote`, move)).body.data).toEqual({ moved: 1 });
    const history = (await get('admin', `/classes/${a.other.id}/history`)).body.data;
    expect(history.find((row: { fullName: string }) => row.fullName === 'Dodi').currentClass).toBe(a.homeroom.name);
    expect((await post('admin', `/classes/${a.other.id}/promote`, { studentIds: [a.students[2].id] })).status).toBe(200);
    expect((await get('admin', `/students/${a.students[2].id}`)).body.data.status).toBe('GRADUATED');
  });
});

describe('account', () => {
  it('changes the password and ends the other sessions', async () => {
    expect(await signIn('second', 'ortu@ma.test')).toBe(200);
    const next = `Baru-${randomBytes(10).toString('base64url')}`;
    expect((await post('guardian', '/auth/change-password', { currentPassword: 'salah-salah', newPassword: next })).status).toBe(400);
    expect((await post('guardian', '/auth/change-password', { currentPassword: password, newPassword: next })).status).toBe(200);
    expect((await get('guardian', '/auth/me')).status).toBe(200);
    expect((await get('second', '/auth/me')).status).toBe(401);
    expect(await signIn('old', 'ortu@ma.test')).toBe(401);
    expect(await signIn('new', 'ortu@ma.test', next)).toBe(200);
  });
});
