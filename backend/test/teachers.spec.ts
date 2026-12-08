// Teachers: adding many from the Excel template (all rows or none), the initial password of a new account, correcting
// a teacher, and who may do it. Two schools, GU and GV, so every route is also tried across schools.
import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { initialPassword, MAX_TEACHER_ROWS } from '../src/academics/teachers.controller.js';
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
const get = (who: string, url: string) => request(server()).get(`/v1${url}`).set('Cookie', cookies[who]);
const send = (method: 'post' | 'put', who: string, url: string, body: object) => request(server())[method](`/v1${url}`).set('Origin', ORIGIN).set('Cookie', cookies[who]).send(body);
const status = async (call: request.Test) => (await call).status;
async function data(call: request.Test) {
  const response = await call;
  expect([response.status, response.body.error?.message]).toEqual([200, undefined]);
  return response.body.data;
}
const login = (email: string, secret: string) => request(server()).post('/v1/auth/login').set('Origin', ORIGIN).send({ email, password: secret });
type Listed = { id: string; employeeNumber: string; fullName: string; email: string | null; homeroomOf: string[] };
const teachersOf = async (who: string) => (await data(get(who, '/teachers'))) as Listed[];

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  db = app.get(Db);
  a = (await seedSchool(db, { code: 'GU', name: 'Sekolah GU', domain: 'ta.test', password, students: ['Ani'] }))!;
  b = (await seedSchool(db, { code: 'GV', name: 'Sekolah GV', domain: 'tb.test', password, students: ['Budi'] }))!;
  for (const [who, email] of Object.entries({ admin: 'admin@ta.test', teacher: 'guru@ta.test', student: 'siswa@ta.test', guardian: 'ortu@ta.test', adminB: 'admin@tb.test' })) {
    const response = await login(email, password);
    expect([email, response.status]).toEqual([email, 200]);
    cookies[who] = (response.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
  }
});

afterAll(async () => {
  await app?.close();
});

describe('the teacher list', () => {
  it('shows the account e-mail and homeroom classes, within the school, to administrators only', async () => {
    const own = await teachersOf('admin');
    expect(own).toEqual([{ id: a.teacher.id, employeeNumber: expect.any(String), fullName: expect.any(String), email: 'guru@ta.test', homeroomOf: [a.homeroom.name] }]);
    expect((await teachersOf('adminB')).map((row) => row.id)).toEqual([b.teacher.id]);
    for (const who of ['teacher', 'student', 'guardian']) expect(await status(get(who, '/teachers'))).toBe(403);
  });
});

describe('importing from the template', () => {
  it('saves nothing and names every wrong row', async () => {
    const before = (await teachersOf('admin')).length;
    const existing = (await teachersOf('admin'))[0].employeeNumber;
    const response = await send('post', 'admin', '/teachers/import', {
      rows: [
        { employeeNumber: 'N-100', fullName: 'Benar Satu' },
        { employeeNumber: '', fullName: 'Tanpa NIP' },
        { employeeNumber: 'N-100', fullName: 'NIP Kembar' },
        { employeeNumber: existing, fullName: 'NIP Sudah Ada' },
        { employeeNumber: 'N-101', fullName: '' },
        { employeeNumber: 'N-102', fullName: 'Email Salah', email: 'bukan-email' },
        { employeeNumber: 'N-103', fullName: 'Email Terpakai', email: 'admin@ta.test' },
        { employeeNumber: 'N-104', fullName: 'Email Kembar A', email: 'kembar@ta.test' },
        { employeeNumber: 'N-105', fullName: 'Email Kembar B', email: 'KEMBAR@ta.test' },
      ],
    });
    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      'Baris 2: NIP / nomor pegawai wajib diisi, maksimal 30 karakter.',
      'Baris 3: NIP N-100 muncul dua kali.',
      `Baris 4: NIP ${existing} sudah terdaftar.`,
      'Baris 5: Nama wajib diisi, maksimal 150 karakter.',
      'Baris 6: Email "bukan-email" tidak valid.',
      'Baris 7: Email admin@ta.test sudah dipakai akun lain.',
      'Baris 9: Email kembar@ta.test muncul dua kali.',
    ]);
    expect((await teachersOf('admin')).length).toBe(before);
    const tooMany = Array.from({ length: MAX_TEACHER_ROWS + 1 }, (_, index) => ({ employeeNumber: `X-${index}`, fullName: `Guru ${index}` }));
    expect(await status(send('post', 'admin', '/teachers/import', { rows: tooMany }))).toBe(400);
    expect(await status(send('post', 'admin', '/teachers/import', { rows: [] }))).toBe(400);
    expect(await status(send('post', 'admin', '/teachers/import', { rows: [{ employeeNumber: 'N-1', fullName: 'X', mapel: 'MTK' }] }))).toBe(400);
  });

  it('adds every row, makes accounts for rows with an e-mail and hands their initial password over once', async () => {
    const result = await data(
      send('post', 'admin', '/teachers/import', {
        rows: [
          { employeeNumber: '198001012005011001', fullName: 'Pak Budi Santoso', email: 'Budi.Santoso@TA.test' },
          { employeeNumber: 'N-200', fullName: 'Bu Sari' },
          { employeeNumber: 'N-201', fullName: 'Bu Rina', email: 'rina@ta.test' },
        ],
      }),
    );
    expect(result).toMatchObject({ created: 3, accounts: 2 });
    expect(result.teachers).toEqual([
      { employeeNumber: '198001012005011001', fullName: 'Pak Budi Santoso', email: 'budi.santoso@ta.test', initialPassword: expect.stringMatching(/^[a-km-zA-HJ-NP-Z2-9]{14}$/) },
      { employeeNumber: 'N-200', fullName: 'Bu Sari', email: null, initialPassword: null },
      { employeeNumber: 'N-201', fullName: 'Bu Rina', email: 'rina@ta.test', initialPassword: expect.stringMatching(/^[a-km-zA-HJ-NP-Z2-9]{14}$/) },
    ]);
    expect(result.teachers[0].initialPassword).not.toBe(result.teachers[2].initialPassword);

    // The new teacher signs in with the initial password, as a teacher of this school.
    const signedIn = await login('budi.santoso@ta.test', result.teachers[0].initialPassword);
    expect(signedIn.status).toBe(200);
    const cookie = (signedIn.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    const me = await request(server()).get('/v1/auth/me').set('Cookie', cookie);
    expect(me.body.data.membership).toMatchObject({ role: 'TEACHER' });
    expect(await status(login('budi.santoso@ta.test', 'salah-sekali-123'))).toBe(401);

    const listed = await teachersOf('admin');
    expect(listed.find((row) => row.employeeNumber === 'N-200')).toMatchObject({ fullName: 'Bu Sari', email: null, homeroomOf: [] });
    expect(listed.find((row) => row.employeeNumber === 'N-201')).toMatchObject({ email: 'rina@ta.test' });
    // Only a hash is stored, and the audit entry carries no password.
    const stored = await db.global.user.findUniqueOrThrow({ where: { email: 'rina@ta.test' }, select: { passwordHash: true } });
    expect(stored.passwordHash).toMatch(/^scrypt\$/);
    expect(stored.passwordHash).not.toContain(result.teachers[2].initialPassword);
    const entries = await db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.findMany({ where: { schoolId: a.schoolId, action: 'teacher.import' } }));
    expect(entries).toHaveLength(1);
    expect(JSON.stringify(entries)).not.toContain(result.teachers[0].initialPassword);
    // The other school does not see them.
    expect((await teachersOf('adminB')).some((row) => row.employeeNumber === 'N-200')).toBe(false);
  });

  it('is for administrators of the school only', async () => {
    for (const who of ['teacher', 'student', 'guardian']) {
      expect(await status(send('post', who, '/teachers/import', { rows: [{ employeeNumber: 'Z-1', fullName: 'Z' }] }))).toBe(403);
    }
    // The same number in another school is a different teacher.
    expect(await data(send('post', 'adminB', '/teachers/import', { rows: [{ employeeNumber: 'N-200', fullName: 'Bu Sari B' }] }))).toMatchObject({ created: 1, accounts: 0 });
  });

  it('makes readable initial passwords without look-alike characters', () => {
    const many = Array.from({ length: 200 }, initialPassword);
    expect(new Set(many).size).toBe(200);
    expect(many.join('')).not.toMatch(/[01OolI]/);
  });
});

describe('correcting a teacher', () => {
  it('changes the number and name, renames the account, and stays within the school', async () => {
    const budi = (await teachersOf('admin')).find((row) => row.employeeNumber === '198001012005011001')!;
    const changed = await data(send('put', 'admin', `/teachers/${budi.id}`, { employeeNumber: '198001012005011002', fullName: 'Pak Budi Santoso, S.Pd.' }));
    expect(changed).toEqual({ id: budi.id, employeeNumber: '198001012005011002', fullName: 'Pak Budi Santoso, S.Pd.' });
    const user = await db.global.user.findUniqueOrThrow({ where: { email: 'budi.santoso@ta.test' }, select: { fullName: true } });
    expect(user.fullName).toBe('Pak Budi Santoso, S.Pd.');

    expect(await status(send('put', 'admin', `/teachers/${budi.id}`, { employeeNumber: 'N-200', fullName: 'Bentrok' }))).toBe(409);
    expect(await status(send('put', 'admin', `/teachers/${budi.id}`, { employeeNumber: '', fullName: 'Kosong' }))).toBe(400);
    expect(await status(send('put', 'adminB', `/teachers/${budi.id}`, { employeeNumber: 'B-1', fullName: 'Dari Sekolah Lain' }))).toBe(404);
    for (const who of ['teacher', 'student', 'guardian']) expect(await status(send('put', who, `/teachers/${budi.id}`, { employeeNumber: 'Z', fullName: 'Z' }))).toBe(403);
    expect((await teachersOf('admin')).find((row) => row.id === budi.id)?.fullName).toBe('Pak Budi Santoso, S.Pd.');
    const audited = await db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.count({ where: { schoolId: a.schoolId, action: 'teacher.update', targetId: budi.id } }));
    expect(audited).toBe(1);
  });
});
