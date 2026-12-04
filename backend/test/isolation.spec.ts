import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { Db } from '../src/database/db.js';
import { seedPlatformAdmin, seedSchool } from '../src/seed-data.js';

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
const post = (who: string, url: string, body: object = {}) =>
  request(server()).post(`/v1${url}`).set('Origin', ORIGIN).set('Cookie', cookies[who]).send(body);
const patch = (who: string, url: string, body: object) =>
  request(server()).patch(`/v1${url}`).set('Origin', ORIGIN).set('Cookie', cookies[who]).send(body);

async function signIn(email: string, secret = password) {
  return request(server()).post('/v1/auth/login').set('Origin', ORIGIN).send({ email, password: secret });
}

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  db = app.get(Db);

  await seedPlatformAdmin(db, 'super@test.test', password);
  a = (await seedSchool(db, { code: 'TA', name: 'Sekolah A', domain: 'a.test', password, students: ['Ayu', 'Budi', 'Cici', 'Dodi'] }))!;
  b = (await seedSchool(db, { code: 'TB', name: 'Sekolah B', domain: 'b.test', password, students: ['Eko', 'Fani'] }))!;

  const users = { adminA: 'admin@a.test', teacherA: 'guru@a.test', studentA: 'siswa@a.test', guardianA: 'ortu@a.test', adminB: 'admin@b.test', platform: 'super@test.test' };
  for (const [who, email] of Object.entries(users)) {
    const response = await signIn(email);
    expect(response.status).toBe(200);
    cookies[who] = response.headers['set-cookie'][0].split(';')[0];
  }
});

afterAll(async () => {
  await app?.close();
});

describe('database isolation (runtime role)', () => {
  it('returns no tenant rows without a school context', async () => {
    expect(await db.global.student.findMany()).toEqual([]);
    expect(await db.global.guardian.findMany()).toEqual([]);
    expect(await db.global.auditLog.findMany()).toEqual([]);
  });

  it('shows only the school in context', async () => {
    const rows = await db.run({ schoolId: a.schoolId }, (tx) => tx.student.findMany());
    expect(rows).toHaveLength(4);
    expect(rows.every((row) => row.schoolId === a.schoolId)).toBe(true);
  });

  it('rejects writing a row for another school', async () => {
    await expect(
      db.run({ schoolId: a.schoolId }, (tx) =>
        tx.student.create({ data: { schoolId: b.schoolId, studentNumber: 'X-1', fullName: 'Penyusup' } }),
      ),
    ).rejects.toThrow();
  });

  it('cannot update another school and cannot link rows across schools', async () => {
    const changed = await db.run({ schoolId: a.schoolId }, (tx) =>
      tx.student.updateMany({ where: { id: b.students[0].id }, data: { fullName: 'Diubah' } }),
    );
    expect(changed.count).toBe(0);
    await expect(
      db.run({ schoolId: a.schoolId }, (tx) =>
        tx.studentGuardian.create({
          data: { schoolId: a.schoolId, studentId: b.students[0].id, guardianId: a.guardian.id, relationship: 'OTHER' },
        }),
      ),
    ).rejects.toThrow();
  });

  it('keeps the audit log append-only', async () => {
    await expect(db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.deleteMany())).rejects.toThrow();
    await expect(db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.updateMany({ data: { action: 'x' } }))).rejects.toThrow();
  });
});

describe('API isolation between schools', () => {
  it('lists only own students', async () => {
    const response = await get('adminA', '/students');
    expect(response.status).toBe(200);
    expect(response.body.data.map((s: { fullName: string }) => s.fullName)).toEqual(['Ayu', 'Budi', 'Cici', 'Dodi']);
  });

  it('answers 404 for another school on read, update, guardians, classes and enrolment', async () => {
    const other = b.students[0].id;
    expect((await get('adminA', `/students/${other}`)).status).toBe(404);
    expect((await patch('adminA', `/students/${other}`, { fullName: 'Diubah' })).status).toBe(404);
    expect((await get('adminA', `/students/${other}/guardians`)).status).toBe(404);
    expect((await get('adminA', `/classes/${b.homeroom.id}`)).status).toBe(404);
    expect((await post('adminA', `/classes/${a.homeroom.id}/students`, { studentId: other })).status).toBe(404);
    const link = await post('adminA', `/students/${a.students[1].id}/guardians`, { guardianId: b.guardian.id, relationship: 'OTHER' });
    expect(link.status).toBe(404);
  });

  it('rejects a schoolId sent by the client', async () => {
    const response = await post('adminA', '/students', { studentNumber: 'S-900', fullName: 'Uji', schoolId: b.schoolId });
    expect(response.status).toBe(400);
  });

  it('lets only an admin change the profile, and only of the own school', async () => {
    expect((await patch('teacherA', '/school/profile', { motto: 'Diubah guru' })).status).toBe(403);
    expect((await patch('adminA', '/school/profile', { motto: 'Motto Sekolah A' })).status).toBe(200);
    expect((await get('studentA', '/school/profile')).body.data.motto).toBe('Motto Sekolah A');
    expect((await get('adminB', '/school/profile')).body.data.motto).toBeNull();
  });

  it('cannot switch into a membership of someone else', async () => {
    const [membership] = (await get('adminB', '/auth/memberships')).body.data;
    expect((await post('adminA', '/auth/switch-school', { membershipId: membership.id })).status).toBe(404);
  });

  it('records sensitive changes in the own school audit log only', async () => {
    const created = await post('adminA', '/students', { studentNumber: 'S-901', fullName: 'Zaki' });
    expect(created.status).toBe(201);
    const own = (await get('adminA', '/school/audit-logs')).body.data;
    expect(own.some((row: { action: string; targetId: string }) => row.action === 'student.create' && row.targetId === created.body.data.id)).toBe(true);
    const other = (await get('adminB', '/school/audit-logs')).body.data;
    expect(other.every((row: { schoolId: string }) => row.schoolId === b.schoolId)).toBe(true);
  });
});

describe('role scope', () => {
  it('limits a teacher to the homeroom class and to reading', async () => {
    const list = await get('teacherA', '/students');
    expect(list.body.data.map((s: { fullName: string }) => s.fullName)).toEqual(['Ayu', 'Budi']);
    expect((await get('teacherA', `/students/${a.students[2].id}`)).status).toBe(404);
    expect((await get('teacherA', `/classes/${a.other.id}`)).status).toBe(404);
    expect((await post('teacherA', '/students', { studentNumber: 'S-902', fullName: 'X' })).status).toBe(403);
  });

  it('limits a guardian to linked children', async () => {
    const children = await get('guardianA', '/guardians/me/children');
    expect(children.body.data.map((s: { fullName: string }) => s.fullName)).toEqual(['Ayu']);
    expect((await get('guardianA', `/guardians/me/children/${a.students[1].id}`)).status).toBe(404);
    expect((await get('guardianA', '/students')).status).toBe(403);
  });

  it('limits a student to the own profile', async () => {
    expect((await get('studentA', '/me/student')).body.data.fullName).toBe('Ayu');
    expect((await get('studentA', '/students')).status).toBe(403);
  });

  it('separates platform operators from school data', async () => {
    expect((await get('platform', '/platform/schools')).status).toBe(200);
    expect((await get('platform', '/students')).status).toBe(403);
    expect((await get('adminA', '/platform/schools')).status).toBe(403);
  });

  it('creates a school with its first administrator', async () => {
    const response = await post('platform', '/platform/schools', {
      code: 'tc', name: 'Sekolah C', admin: { email: 'admin@c.test', password, fullName: 'Admin C' },
    });
    expect(response.status).toBe(201);
    expect((await signIn('admin@c.test')).status).toBe(200);
  });
});

describe('sessions', () => {
  it('requires authentication and a trusted origin', async () => {
    expect((await request(server()).get('/v1/students')).status).toBe(401);
    const foreign = await request(server()).post('/v1/auth/logout').set('Origin', 'http://evil.example').set('Cookie', cookies.adminA);
    expect(foreign.status).toBe(403);
  });

  it('gives the same answer for a wrong password and an unknown account, then rate limits', async () => {
    const wrong = await signIn('admin@b.test', 'salah-sekali-123');
    const unknown = await signIn('tidak-ada@b.test', 'salah-sekali-123');
    expect(wrong.status).toBe(401);
    expect(unknown.body.error.message).toBe(wrong.body.error.message);
    let last = 0;
    for (let i = 0; i < 9; i++) last = (await signIn('korban@b.test', 'salah-sekali-123')).status;
    expect(last).toBe(429);
  });

  it('rotates on refresh and ends on logout', async () => {
    const old = cookies.studentA;
    const refreshed = await post('studentA', '/auth/refresh');
    expect(refreshed.status).toBe(200);
    expect((await request(server()).get('/v1/auth/me').set('Cookie', old)).status).toBe(401);
    cookies.studentA = refreshed.headers['set-cookie'][0].split(';')[0];
    expect((await post('studentA', '/auth/logout')).status).toBe(200);
    expect((await get('studentA', '/auth/me')).status).toBe(401);
  });
});
