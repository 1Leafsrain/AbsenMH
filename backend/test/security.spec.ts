// Second step and password reset, cards and face terminals (simulated), teachers' attendance and student violations.
// Two schools, SA and SB, so every new resource is also tested against reading or writing across schools.
import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { codeAt, fromBase32, stepOf } from '../src/auth/mfa.js';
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
const ids: Record<string, string> = {};

const server = () => app.getHttpServer();
const send = (method: 'post' | 'put' | 'delete', who: string, url: string, body?: object) => {
  const call = request(server())[method](`/v1${url}`).set('Origin', ORIGIN).set('Cookie', cookies[who]);
  return body ? call.send(body) : call;
};
const get = (who: string, url: string) => request(server()).get(`/v1${url}`).set('Cookie', cookies[who]);
const post = (who: string, url: string, body: object = {}) => send('post', who, url, body);
const put = (who: string, url: string, body: object) => send('put', who, url, body);
const status = async (call: request.Test) => (await call).status;
const login = (email: string, pass = password) => request(server()).post('/v1/auth/login').set('Origin', ORIGIN).send({ email, password: pass });
const cookieOf = (response: request.Response) => (response.headers['set-cookie'] as unknown as string[])[0].split(';')[0];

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
const weekend = [0, 6].includes(new Date(schoolDay()).getUTCDay());
const tap = (who: string, deviceId: string, identifier: string, extra: object = {}) => post(who, `/devices/${deviceId}/simulate-tap`, { identifier, ...extra });
const nowCode = (secret: string, ahead = 0) => codeAt(fromBase32(secret), stepOf() + ahead);

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  db = app.get(Db);
  a = (await seedSchool(db, { code: 'SA', name: 'Sekolah SA', domain: 'sa.test', password, students: ['Ayu', 'Budi', 'Cici', 'Dodi'] }))!;
  b = (await seedSchool(db, { code: 'SB', name: 'Sekolah SB', domain: 'sb.test', password, students: ['Eko', 'Fani'] }))!;
  await seedPlatformAdmin(db, 'root@sp.test', password);
  for (const school of [a, b]) {
    await db.run({ schoolId: school.schoolId }, async (tx) => {
      await tx.academicYear.updateMany({ where: { schoolId: school.schoolId }, data: { startDate: new Date(schoolDay(-100)), endDate: new Date(schoolDay(100)) } });
      await tx.classStudent.updateMany({ where: { schoolId: school.schoolId }, data: { startDate: new Date(schoolDay(-60)) } });
    });
  }
  for (const [who, email] of Object.entries({
    admin: 'admin@sa.test', teacher: 'guru@sa.test', student: 'siswa@sa.test', guardian: 'ortu@sa.test', adminB: 'admin@sb.test', studentB: 'siswa@sb.test', root: 'root@sp.test',
  })) {
    const response = await login(email);
    expect([email, response.status]).toEqual([email, 200]);
    cookies[who] = cookieOf(response);
  }
  ids.other = await created('admin', '/teachers', { employeeNumber: 'G-002', fullName: 'Guru Lain', account: { email: 'lain@sa.test', password } });
  cookies.other = cookieOf(await login('lain@sa.test'));
});

afterAll(async () => {
  await app?.close();
});

describe('authenticator codes', () => {
  it('matches the published RFC 6238 vector', () => {
    // Appendix B: secret "12345678901234567890", time 59 s, step 1 -> 94287082 (8 digits); six digits are its last six.
    expect(codeAt(Buffer.from('12345678901234567890'), 1)).toBe('287082');
  });
});

describe('second step at sign-in', () => {
  const second: { secret?: string; recovery: string[]; usedCode?: string } = { recovery: [] };

  it('is off until the owner confirms a code from the app', async () => {
    expect((await data(get('teacher', '/auth/mfa'))).enabled).toBe(false);
    const begun = await data(post('teacher', '/auth/mfa/setup'));
    second.secret = begun.secret as string;
    expect(begun.uri).toContain('otpauth://totp/');
    // Started but not confirmed: signing in still needs the password only.
    expect((await login('guru@sa.test')).body.data.mfaRequired).toBe(false);
    expect(await status(post('teacher', '/auth/mfa/enable', { code: '000000' }))).toBe(400);
    const done = await data(post('teacher', '/auth/mfa/enable', { code: nowCode(second.secret) }));
    second.recovery = done.recoveryCodes as string[];
    expect(second.recovery).toHaveLength(8);
    expect(await data(get('teacher', '/auth/mfa'))).toMatchObject({ enabled: true, recoveryCodesLeft: 8 });
    // The secret is encrypted at rest.
    const stored = await db.global.mfaCredential.findUniqueOrThrow({ where: { userId: (await db.global.user.findUniqueOrThrow({ where: { email: 'guru@sa.test' } })).id } });
    expect(stored.secretCipher.startsWith('v1.')).toBe(true);
    expect(stored.secretCipher).not.toContain(second.secret);
  });

  it('gives no session for the password alone', async () => {
    const response = await login('guru@sa.test');
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ mfaRequired: true });
    expect(response.headers['set-cookie']).toBeUndefined();
    ids.challenge = response.body.data.challenge;
    expect(await status(request(server()).post('/v1/auth/mfa/verify').set('Origin', ORIGIN).send({ challenge: ids.challenge, code: '000000' }))).toBe(401);
    // The code that confirmed the setup is spent, so the next sign-in needs the one for the following 30 seconds.
    second.usedCode = nowCode(second.secret!, 1);
    expect(await status(request(server()).post('/v1/auth/mfa/verify').set('Origin', ORIGIN).send({ challenge: ids.challenge, code: nowCode(second.secret!) }))).toBe(401);
    const verify = await request(server()).post('/v1/auth/mfa/verify').set('Origin', ORIGIN).send({ challenge: ids.challenge, code: second.usedCode });
    expect(verify.status).toBe(200);
    cookies.teacher2 = cookieOf(verify);
    expect(await status(get('teacher2', '/auth/me'))).toBe(200);
    // A challenge is single use.
    expect(await status(request(server()).post('/v1/auth/mfa/verify').set('Origin', ORIGIN).send({ challenge: ids.challenge, code: second.usedCode }))).toBe(401);
  });

  it('refuses a code that was already used and locks a challenge after five wrong tries', async () => {
    const replay = (await login('guru@sa.test')).body.data.challenge as string;
    const verify = (challenge: string, code: string) => request(server()).post('/v1/auth/mfa/verify').set('Origin', ORIGIN).send({ challenge, code });
    expect((await verify(replay, second.usedCode!)).status).toBe(401);

    const locked = (await login('guru@sa.test')).body.data.challenge as string;
    for (let attempt = 0; attempt < 5; attempt++) expect((await verify(locked, '111111')).status).toBe(401);
    // Even a valid recovery code is refused once the challenge is used up, and it stays unspent.
    expect((await verify(locked, second.recovery[1])).status).toBe(401);
  });

  it('accepts each recovery code once, and an administrator can clear a lost phone', async () => {
    const verify = (challenge: string, code: string) => request(server()).post('/v1/auth/mfa/verify').set('Origin', ORIGIN).send({ challenge, code });
    const first = (await login('guru@sa.test')).body.data.challenge as string;
    expect((await verify(first, second.recovery[1])).status).toBe(200);
    const again = (await login('guru@sa.test')).body.data.challenge as string;
    expect((await verify(again, second.recovery[1])).status).toBe(401);
    expect((await data(get('teacher2', '/auth/mfa'))).recoveryCodesLeft).toBe(7);

    const accounts = (await data(get('admin', '/accounts?q=guru@sa.test'))) as { userId: string; mfaEnabled: boolean }[];
    expect(accounts).toHaveLength(1);
    expect(accounts[0].mfaEnabled).toBe(true);
    ids.teacherUser = accounts[0].userId;
    expect(await status(post('teacher', `/accounts/${ids.teacherUser}/reset-mfa`))).toBe(403);
    expect(await status(post('adminB', `/accounts/${ids.teacherUser}/reset-mfa`))).toBe(404);
    expect(await status(post('admin', `/accounts/${ids.teacherUser}/reset-mfa`))).toBe(201);
    const after = await login('guru@sa.test');
    expect(after.body.data.mfaRequired).toBe(false);
    // Clearing the second step also ends the sessions the person had.
    expect(await status(get('teacher2', '/auth/me'))).toBe(401);
    expect(await status(get('teacher', '/auth/me'))).toBe(401);
    cookies.teacher = cookieOf(after);
    expect(await db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.count({ where: { action: 'account.mfa_reset' } }))).toBe(1);
  });

  it('is required of administrators when enforcement is on, and cannot be turned off by them', async () => {
    process.env.MFA_ENFORCE = '1';
    try {
      // Others are not asked.
      expect(await status(get('student', '/auth/me'))).toBe(200);
      expect(await status(get('studentB', '/notifications'))).toBe(200);
      expect((await data(get('adminB', '/auth/me'))).mfaSetupRequired).toBe(true);
      expect(await status(get('adminB', '/students'))).toBe(403);
      expect(await status(get('root', '/platform/schools'))).toBe(403);
      const begun = await data(post('adminB', '/auth/mfa/setup'));
      const done = await data(post('adminB', '/auth/mfa/enable', { code: nowCode(begun.secret) }));
      expect(done.recoveryCodes).toHaveLength(8);
      expect(await status(get('adminB', '/students'))).toBe(200);
      expect(await status(post('adminB', '/auth/mfa/disable', { password, code: done.recoveryCodes[0] }))).toBe(403);
      expect((await login('admin@sb.test')).body.data.mfaRequired).toBe(true);
    } finally {
      delete process.env.MFA_ENFORCE;
    }
  });
});

describe('password reset', () => {
  it('answers the same for any address and stores a link only for real accounts', async () => {
    const known = await request(server()).post('/v1/auth/forgot-password').set('Origin', ORIGIN).send({ email: 'siswa@sa.test' });
    const unknown = await request(server()).post('/v1/auth/forgot-password').set('Origin', ORIGIN).send({ email: 'nobody@sa.test' });
    expect([known.status, unknown.status]).toEqual([200, 200]);
    expect(known.body).toEqual(unknown.body);
    const user = await db.global.user.findUniqueOrThrow({ where: { email: 'siswa@sa.test' } });
    expect(await db.global.passwordReset.count({ where: { userId: user.id } })).toBe(1);
    // Only a hash is stored, and the response carries no token.
    expect(JSON.stringify(known.body)).not.toMatch(/token/i);
    expect(await status(request(server()).post('/v1/auth/reset-password').set('Origin', ORIGIN).send({ token: 'x'.repeat(43), newPassword: 'A-very-long-new-password' }))).toBe(400);
  });

  it('lets an administrator hand a link to someone in their own school only', async () => {
    const list = (await data(get('admin', '/accounts'))) as { userId: string; email: string; role: string }[];
    expect(list.map((row) => row.email)).toEqual(expect.arrayContaining(['siswa@sa.test', 'guru@sa.test', 'ortu@sa.test']));
    expect(list.some((row) => row.email.endsWith('@sb.test'))).toBe(false);
    expect((await data(get('adminB', '/accounts'))).every((row: { email: string }) => row.email.endsWith('@sb.test'))).toBe(true);
    const student = list.find((row) => row.email === 'siswa@sa.test')!;
    const adminSelf = list.find((row) => row.email === 'admin@sa.test')!;
    ids.adminUser = adminSelf.userId;

    expect(await status(get('teacher', '/accounts'))).toBe(403);
    expect(await status(post('student', `/accounts/${student.userId}/reset-password-link`))).toBe(403);
    expect(await status(post('adminB', `/accounts/${student.userId}/reset-password-link`))).toBe(404);
    expect(await status(post('admin', `/accounts/${adminSelf.userId}/reset-password-link`))).toBe(400);

    const issued = await post('admin', `/accounts/${student.userId}/reset-password-link`);
    expect(issued.status).toBe(201);
    const { token, path } = issued.body.data as { token: string; path: string };
    expect(path).toBe(`/reset-sandi?token=${token}`);

    const reset = (value: string, pass: string) => request(server()).post('/v1/auth/reset-password').set('Origin', ORIGIN).send({ token: value, newPassword: pass });
    expect((await reset(token, 'short')).status).toBe(400);
    const next = `Baru-${randomBytes(9).toString('base64url')}`;
    expect((await reset(token, next)).status).toBe(200);
    // Single use, the old password and the old sessions are gone, the new password works.
    expect((await reset(token, next)).status).toBe(400);
    expect((await login('siswa@sa.test')).status).toBe(401);
    expect(await status(get('student', '/auth/me'))).toBe(401);
    expect((await login('siswa@sa.test', next)).status).toBe(200);
    cookies.student = cookieOf(await login('siswa@sa.test', next));
    // The school of the person sees that their password was reset, and by what means.
    expect(await db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.count({ where: { action: 'auth.reset_completed', result: 'success' } }))).toBe(1);
    expect(await db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.count({ where: { action: 'account.reset_link_issued' } }))).toBeGreaterThanOrEqual(1);
  });

  it('does not accept an expired link, and a newer link cancels an older one', async () => {
    const guardian = (await db.global.user.findUniqueOrThrow({ where: { email: 'ortu@sa.test' } })).id;
    const link = async () => (await post('admin', `/accounts/${guardian}/reset-password-link`)).body.data as { token: string };
    const first = await link();
    const second = await link();
    const reset = (token: string) => request(server()).post('/v1/auth/reset-password').set('Origin', ORIGIN).send({ token, newPassword: `Lain-${randomBytes(9).toString('base64url')}` });
    expect((await reset(first.token)).status).toBe(400);
    await db.global.passwordReset.updateMany({ where: { userId: guardian, usedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await reset(second.token)).status).toBe(400);
  });

  it('lets the platform operator reissue a link for the administrator of a school, and nobody else', async () => {
    const admin = await db.global.user.findUniqueOrThrow({ where: { email: 'admin@sa.test' } });
    expect(await status(post('admin', `/platform/schools/${a.schoolId}/admins/${admin.id}/reset-password-link`))).toBe(403);
    expect(await status(post('root', `/platform/schools/${b.schoolId}/admins/${admin.id}/reset-password-link`))).toBe(404);
    const issued = await post('root', `/platform/schools/${a.schoolId}/admins/${admin.id}/reset-password-link`);
    expect(issued.status).toBe(201);
    const student = await db.global.user.findUniqueOrThrow({ where: { email: 'siswa@sa.test' } });
    expect(await status(post('root', `/platform/schools/${a.schoolId}/admins/${student.id}/reset-password-link`))).toBe(404);
  });
});

describe('cards, face references and taps (simulated devices)', () => {
  const student = (index: number) => a.students[index];

  it('registers devices, and only simulated ones for face recognition', async () => {
    const reader = await post('admin', '/devices', { name: 'Gerbang Utara', kind: 'RFID_READER', location: 'Gerbang' });
    expect(reader.status).toBe(201);
    ids.reader = reader.body.data.id;
    expect(reader.body.data).toMatchObject({ simulated: true, kind: 'RFID_READER' });
    expect(reader.body.data.token).toMatch(/^dv1\./);
    expect(JSON.stringify(await data(get('admin', '/devices')))).not.toContain('dv1.');
    expect(await status(post('admin', '/devices', { name: 'Wajah', kind: 'FACE_TERMINAL', simulated: false }))).toBe(400);
    ids.face = await created('admin', '/devices', { name: 'Terminal Wajah (simulasi)', kind: 'FACE_TERMINAL' });
    for (const who of ['teacher', 'student', 'guardian']) expect(await status(get(who, '/devices'))).toBe(403);
    expect(await status(post('teacher', '/devices', { name: 'x', kind: 'RFID_READER' }))).toBe(403);
  });

  it('keeps a card to one person of the same school', async () => {
    const make = (who: string, body: object) => post(who, '/credentials', body);
    expect((await make('admin', { kind: 'RFID_CARD', identifier: 'a1b2c3d4', studentId: student(0).id })).status).toBe(201);
    // Written in lower case, kept in upper case, and not usable twice.
    expect((await get('admin', '/credentials')).body.data[0].identifier).toBe('A1B2C3D4');
    expect((await make('admin', { kind: 'RFID_CARD', identifier: 'A1B2C3D4', studentId: student(1).id })).status).toBe(409);
    expect((await make('admin', { kind: 'RFID_CARD', identifier: 'zzzz', studentId: student(1).id })).status).toBe(400);
    expect((await make('admin', { kind: 'RFID_CARD', identifier: 'B1B1B1B1' })).status).toBe(400);
    expect((await make('admin', { kind: 'RFID_CARD', identifier: 'B1B1B1B1', studentId: student(1).id, teacherId: a.teacher.id })).status).toBe(400);
    expect((await make('adminB', { kind: 'RFID_CARD', identifier: 'B1B1B1B1', studentId: student(1).id })).status).toBe(404);
    expect((await make('teacher', { kind: 'RFID_CARD', identifier: 'B1B1B1B1', studentId: student(1).id })).status).toBe(403);
    expect((await make('admin', { kind: 'RFID_CARD', identifier: 'B2B2B2B2', studentId: student(1).id })).status).toBe(201);
    expect((await make('admin', { kind: 'RFID_CARD', identifier: 'C3C3C3C3', studentId: student(3).id })).status).toBe(201);
    expect((await make('admin', { kind: 'RFID_CARD', identifier: 'D4D4D4D4', teacherId: a.teacher.id })).status).toBe(201);
    expect((await make('admin', { kind: 'FACE_REF', identifier: 'face-cici-001', studentId: student(2).id })).status).toBe(201);
    expect((await data(get('adminB', '/credentials')))).toEqual([]);
  });

  it('lists cards a page at a time, with search and filters, only within the school', async () => {
    const list = async (query: string, who = 'admin') =>
      ((await data(get(who, `/credentials?${query}`))) as { identifier: string }[]).map((row) => row.identifier).sort();
    expect(await list('q=ayu')).toEqual(['A1B2C3D4']);
    expect(await list('q=b2b2')).toEqual(['B2B2B2B2']);
    expect(await list('q=S-004')).toEqual(['C3C3C3C3']);
    expect(await list('holder=TEACHER')).toEqual(['D4D4D4D4']);
    expect(await list('kind=FACE_REF')).toEqual(['face-cici-001']);
    expect(await list(`classId=${a.homeroom.id}`)).toEqual(['A1B2C3D4', 'B2B2B2B2']);
    expect(await list(`classId=${a.homeroom.id}&q=budi`)).toEqual(['B2B2B2B2']);
    expect((await data(get('admin', '/credentials?q=ayu')))[0].student).toEqual({ id: student(0).id, fullName: 'Ayu', studentNumber: 'S-001', className: a.homeroom.name });

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: request.Response = await get('admin', `/credentials?limit=2${cursor ? `&cursor=${cursor}` : ''}`);
      expect(page.body.data.length).toBeLessThanOrEqual(2);
      seen.push(...page.body.data.map((row: { id: string }) => row.id));
      cursor = page.body.meta.nextCursor;
    } while (cursor);
    expect(new Set(seen).size).toBe(5);
    expect(seen).toHaveLength(5);

    const budi = (await data(get('admin', '/credentials?q=budi')))[0];
    expect(await status(post('admin', `/credentials/${budi.id}/block`))).toBe(200);
    expect(await list('status=BLOCKED')).toEqual(['B2B2B2B2']);
    expect(await data(get('admin', '/credentials/summary'))).toEqual({ total: 5, cards: 4, faces: 1, active: 4, blocked: 1, facesWithoutConsent: 1, studentsWithoutCard: 2 });
    expect(await status(post('admin', `/credentials/${budi.id}/unblock`))).toBe(200);
    // Cici has only a face reference, so she still needs a card.
    expect(await data(get('admin', '/credentials/summary'))).toMatchObject({ active: 5, blocked: 0, studentsWithoutCard: 1 });

    expect(await list('q=ayu', 'adminB')).toEqual([]);
    expect(await list(`classId=${a.homeroom.id}`, 'adminB')).toEqual([]);
    expect(await data(get('adminB', '/credentials/summary'))).toMatchObject({ total: 0, studentsWithoutCard: 2 });
    expect(await status(get('admin', '/credentials?status=LOST'))).toBe(400);
    expect(await status(get('admin', '/credentials?classId=bukan-id'))).toBe(400);
    for (const who of ['teacher', 'student', 'guardian']) {
      expect(await status(get(who, '/credentials?q=ayu'))).toBe(403);
      expect(await status(get(who, '/credentials/summary'))).toBe(403);
    }
  });

  it('makes a card number for every student itself, and replaces a lost card', async () => {
    const shape = /^[0-9A-F]{10}$/;
    const cardsOf = async (name: string) =>
      (await data(get('admin', `/credentials?kind=RFID_CARD&q=${name}`))) as { id: string; identifier: string; status: string }[];

    // Cici has only a face reference; the others keep the numbers typed in earlier.
    expect(await status(post('teacher', '/credentials/issue-missing'))).toBe(403);
    expect(await data(post('admin', '/credentials/issue-missing'))).toEqual({ issued: 1 });
    expect(await data(post('admin', '/credentials/issue-missing'))).toEqual({ issued: 0 });
    const [cici] = await cardsOf('cici');
    expect(cici.identifier).toMatch(shape);
    expect(await list('admin')).toMatchObject({ studentsWithoutCard: 0 });
    // Issuing in one school leaves the other alone.
    expect(await list('adminB')).toMatchObject({ total: 0, studentsWithoutCard: 2 });

    const made = await post('admin', '/students', { studentNumber: 'S-050', fullName: 'Gilang' });
    expect(made.status).toBe(201);
    expect(made.body.data.cardNumber).toMatch(shape);
    expect((await cardsOf('gilang')).map((row) => row.identifier)).toEqual([made.body.data.cardNumber]);
    const tapped = await data(tap('admin', ids.reader, made.body.data.cardNumber));
    expect(tapped).toMatchObject({ result: 'ACCEPTED', holder: { type: 'STUDENT', name: 'Gilang' } });

    const imported = await post('admin', '/students/import', { rows: [{ studentNumber: 'S-051', fullName: 'Hana' }, { studentNumber: 'S-052', fullName: 'Indra' }] });
    expect(imported.body.data).toMatchObject({ created: 2, cards: 2 });
    const [hana] = await cardsOf('hana');
    const [indra] = await cardsOf('indra');
    expect(imported.body.data.students).toEqual([
      { studentNumber: 'S-051', fullName: 'Hana', className: null, cardNumber: hana.identifier },
      { studentNumber: 'S-052', fullName: 'Indra', className: null, cardNumber: indra.identifier },
    ]);
    expect(hana.identifier).toMatch(shape);
    expect(hana.identifier).not.toBe(indra.identifier);

    expect(await status(post('adminB', `/credentials/${hana.id}/replace`))).toBe(404);
    expect(await status(post('teacher', `/credentials/${hana.id}/replace`))).toBe(403);
    const teacherCard = (await data(get('admin', '/credentials?holder=TEACHER')))[0];
    expect(await status(post('admin', `/credentials/${teacherCard.id}/replace`))).toBe(404);
    const replaced = await data(post('admin', `/credentials/${hana.id}/replace`));
    expect(replaced.identifier).toMatch(shape);
    expect(replaced.identifier).not.toBe(hana.identifier);
    const after = await cardsOf('hana');
    expect(after.map((row) => [row.identifier, row.status]).sort()).toEqual([[hana.identifier, 'BLOCKED'], [replaced.identifier, 'ACTIVE']].sort());

    const exported = (await data(get('admin', '/credentials/export?holder=STUDENT&kind=RFID_CARD'))) as { identifier: string }[];
    expect(exported.map((row) => row.identifier)).toEqual(expect.arrayContaining([made.body.data.cardNumber, replaced.identifier, hana.identifier, 'A1B2C3D4']));
    expect(exported.map((row) => row.identifier)).not.toContain('D4D4D4D4');
    expect(await data(get('adminB', '/credentials/export'))).toEqual([]);
    expect(await status(get('admin', '/credentials/export?limit=5'))).toBe(400);
    expect(await status(get('teacher', '/credentials/export'))).toBe(403);
    const audited = await db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.groupBy({ by: ['action'], where: { schoolId: a.schoolId, action: { startsWith: 'credential.' } } }));
    expect(audited.map((row) => row.action)).toEqual(expect.arrayContaining(['credential.issue', 'credential.replace', 'credential.export']));

    async function list(who: string) {
      return data(get(who, '/credentials/summary'));
    }
  });

  it('turns an accepted tap into a daily mark and counts a double tap once', async () => {
    const unknown = await data(tap('admin', ids.reader, 'FFFFFFFF'));
    expect(unknown).toMatchObject({ result: 'UNKNOWN_CREDENTIAL', holder: null, effect: null });

    const first = await data(tap('admin', ids.reader, 'a1b2c3d4'));
    expect(first).toMatchObject({ result: 'ACCEPTED', direction: 'IN', holder: { type: 'STUDENT', name: 'Ayu' } });
    expect(first.effect).toBe(weekend ? 'NOT_SCHOOL_DAY' : 'PRESENT');
    const marks = () => db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceMark.findMany({ where: { studentId: student(0).id } }));
    if (weekend) expect(await marks()).toHaveLength(0);
    else expect(await marks()).toMatchObject([{ status: 'PRESENT', source: 'RFID', arrivedAt: expect.any(Date) }]);

    expect(await data(tap('admin', ids.reader, 'A1B2C3D4'))).toMatchObject({ result: 'DUPLICATE', effect: null });
    expect(await marks()).toHaveLength(weekend ? 0 : 1);
  });

  it('never overwrites what a teacher ticked, and a later correction takes the mark over', async () => {
    if (weekend) return;
    const day = schoolDay();
    expect(await status(put('teacher', '/attendance/roll', { classId: a.homeroom.id, date: day, entries: [{ studentId: student(1).id, status: 'SICK' }] }))).toBe(200);
    expect(await data(tap('admin', ids.reader, 'B2B2B2B2'))).toMatchObject({ result: 'ACCEPTED', effect: 'KEPT_MANUAL' });
    const roll = await data(get('teacher', `/attendance/roll?classId=${a.homeroom.id}&date=${day}`));
    const bySource = Object.fromEntries(roll.students.map((row: { fullName: string; source: string | null }) => [row.fullName, row.source]));
    expect(bySource).toMatchObject({ Ayu: 'RFID', Budi: 'MANUAL' });
    expect(await status(put('teacher', '/attendance/roll', { classId: a.homeroom.id, date: day, entries: [{ studentId: student(0).id, status: 'ABSENT' }] }))).toBe(200);
    const after = await data(get('teacher', `/attendance/roll?classId=${a.homeroom.id}&date=${day}`));
    expect(after.students.find((row: { fullName: string }) => row.fullName === 'Ayu')).toMatchObject({ status: 'ABSENT', source: 'MANUAL' });
  });

  it('marks a student late only after the start time and grace period the school set', async () => {
    expect(await status(put('teacher', '/settings/attendance', { attendanceStart: '00:00', lateAfterMinutes: 0 }))).toBe(403);
    expect(await status(put('admin', '/settings/attendance', { attendanceStart: '25:00', lateAfterMinutes: 0 }))).toBe(400);
    expect(await status(put('admin', '/settings/attendance', { attendanceStart: '00:00', lateAfterMinutes: 0 }))).toBe(200);
    const late = await data(tap('admin', ids.reader, 'C3C3C3C3'));
    expect(late.effect).toBe(weekend ? 'NOT_SCHOOL_DAY' : 'LATE');
    expect(await status(put('admin', '/settings/attendance', { lateAfterMinutes: 15 }))).toBe(200);
    expect(await data(get('admin', '/settings/attendance'))).toEqual({ attendanceStart: null, lateAfterMinutes: 15, departureStart: null, dismissalTime: null });
  });

  it('refuses a blocked card', async () => {
    const cards = (await data(get('admin', '/credentials'))) as { id: string; identifier: string }[];
    const card = cards.find((row) => row.identifier === 'B2B2B2B2')!;
    expect(await status(post('adminB', `/credentials/${card.id}/block`))).toBe(404);
    expect(await status(post('admin', `/credentials/${card.id}/block`))).toBe(200);
    expect(await data(tap('admin', ids.reader, 'B2B2B2B2'))).toMatchObject({ result: 'BLOCKED_CREDENTIAL' });
    expect(await status(post('admin', `/credentials/${card.id}/unblock`))).toBe(200);
  });

  it('does nothing for a face reference until consent is recorded, and again after it is withdrawn', async () => {
    const cards = (await data(get('admin', '/credentials'))) as { id: string; identifier: string }[];
    const face = cards.find((row) => row.identifier === 'face-cici-001')!;
    expect(await data(tap('admin', ids.face, 'face-cici-001'))).toMatchObject({ result: 'NO_CONSENT', effect: null });
    // A card number is not a face reference, and the reverse.
    expect(await data(tap('admin', ids.face, 'A1B2C3D4'))).toMatchObject({ result: 'UNKNOWN_CREDENTIAL' });
    expect(await data(tap('admin', ids.reader, 'face-cici-001'))).toMatchObject({ result: 'UNKNOWN_CREDENTIAL' });
    const marks = () => db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceMark.count({ where: { studentId: student(2).id } }));
    expect(await marks()).toBe(0);

    expect(await status(post('admin', `/credentials/${face.id}/consent`, {}))).toBe(400);
    expect(await status(post('adminB', `/credentials/${face.id}/consent`, { note: 'Wali menyetujui' }))).toBe(404);
    expect(await status(post('admin', `/credentials/${face.id}/consent`, { note: 'Wali menyetujui secara tertulis (data uji)' }))).toBe(200);
    const accepted = await data(tap('admin', ids.face, 'face-cici-001'));
    expect(accepted).toMatchObject({ result: 'ACCEPTED', holder: { name: 'Cici' } });
    expect(await marks()).toBe(weekend ? 0 : 1);
    if (!weekend) expect(await db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceMark.findFirstOrThrow({ where: { studentId: student(2).id } }))).toMatchObject({ source: 'FACE' });
    expect(await status(post('admin', `/credentials/${face.id}/withdraw-consent`))).toBe(200);
    expect(await data(tap('admin', ids.face, 'face-cici-001'))).toMatchObject({ result: 'NO_CONSENT' });
  });

  it('accepts taps from a real reader with its token, counts a resent tap once, and rejects bad tokens', async () => {
    const real = await post('admin', '/devices', { name: 'Pembaca Ruang Guru', kind: 'RFID_READER', simulated: false });
    expect(real.status).toBe(201);
    const { id: deviceId, token } = real.body.data as { id: string; token: string };
    expect(await status(tap('admin', deviceId, 'D4D4D4D4'))).toBe(400);

    // A reader is no browser: no cookie and no Origin header.
    const ingest = (value: string | undefined, events: object[]) => {
      const call = request(server()).post('/v1/devices/events');
      return (value ? call.set('X-Device-Token', value) : call).send({ events });
    };
    const first = await ingest(token, [{ eventKey: 'rd-000001', identifier: 'd4d4d4d4' }]);
    expect(first.status).toBe(200);
    expect(first.body.data.results[0]).toMatchObject({ result: 'ACCEPTED', direction: 'IN', replay: false, effect: expect.stringMatching(/^STAFF_/), holder: { type: 'TEACHER' } });
    const resent = await ingest(token, [{ eventKey: 'rd-000001', identifier: 'd4d4d4d4' }]);
    expect(resent.body.data.results[0]).toMatchObject({ result: 'ACCEPTED', replay: true });
    const log = await db.run({ schoolId: a.schoolId }, (tx) => tx.accessEvent.count({ where: { deviceId, eventKey: 'rd-000001' } }));
    expect(log).toBe(1);

    // Without a token the request is not even a device's: the browser-origin rule answers first.
    expect((await ingest(undefined, [{ eventKey: 'rd-000002', identifier: 'd4d4d4d4' }])).status).toBe(403);
    expect((await ingest(`${token}x`, [{ eventKey: 'rd-000002', identifier: 'd4d4d4d4' }])).status).toBe(401);
    // The school named in the token must be the one that issued it.
    expect((await ingest(token.replace(a.schoolId, b.schoolId), [{ eventKey: 'rd-000002', identifier: 'd4d4d4d4' }])).status).toBe(401);
    expect((await ingest(token, [{ eventKey: 'rd-000003', identifier: 'd4d4d4d4', occurredAt: new Date(Date.now() + 3_600_000).toISOString() }])).status).toBe(400);
    expect((await ingest(token, [{ eventKey: 'x', identifier: 'd4d4d4d4' }])).status).toBe(400);
    // Another school's reader cannot use this school's card.
    const other = await post('adminB', '/devices', { name: 'Pembaca B', kind: 'RFID_READER', simulated: false });
    expect((await ingest(other.body.data.token, [{ eventKey: 'rd-000009', identifier: 'd4d4d4d4' }])).body.data.results[0]).toMatchObject({ result: 'UNKNOWN_CREDENTIAL' });

    expect(await status(post('adminB', `/devices/${deviceId}/revoke`))).toBe(404);
    expect(await status(post('admin', `/devices/${deviceId}/revoke`))).toBe(200);
    expect((await ingest(token, [{ eventKey: 'rd-000004', identifier: 'd4d4d4d4' }])).status).toBe(401);
  });

  it('shows the tap log to an administrator of the same school only', async () => {
    const events = (await data(get('admin', '/devices/events'))) as { result: string; device: { name: string }; simulated: boolean }[];
    expect(events.length).toBeGreaterThan(8);
    expect(events.some((event) => event.result === 'UNKNOWN_CREDENTIAL')).toBe(true);
    expect(events.every((event) => event.device.name !== 'Pembaca B')).toBe(true);
    expect((await data(get('admin', '/devices/events?result=DUPLICATE'))).every((event: { result: string }) => event.result === 'DUPLICATE')).toBe(true);
    expect((await data(get('adminB', '/devices/events'))).every((event: { device: { name: string } }) => event.device.name === 'Pembaca B')).toBe(true);
    expect(await status(get('teacher', '/devices/events'))).toBe(403);
    expect(await status(tap('adminB', ids.reader, 'A1B2C3D4'))).toBe(404);
  });
});

describe('attendance of teachers', () => {
  const today = () => schoolDay();

  it('is ticked by an administrator and corrected with an audit trail', async () => {
    const sheet = await data(get('admin', `/teacher-attendance/day?date=${today()}`));
    expect(sheet.teachers.map((row: { employeeNumber: string }) => row.employeeNumber).sort()).toEqual(['G-001', 'G-002']);
    // G-001 tapped in earlier, so the record already exists and was made by a card.
    expect(sheet.teachers.find((row: { employeeNumber: string }) => row.employeeNumber === 'G-001').record).toMatchObject({ source: 'RFID', checkInAt: expect.any(String) });

    const entries = [{ teacherId: ids.other, status: 'SICK', note: 'Surat dokter (data uji)' }];
    expect(await data(put('admin', '/teacher-attendance', { date: today(), entries }))).toEqual({ added: 1, changed: 0 });
    expect(await data(put('admin', '/teacher-attendance', { date: today(), entries: [{ teacherId: ids.other, status: 'EXCUSED' }] }))).toEqual({ added: 0, changed: 1 });
    expect(await data(put('admin', '/teacher-attendance', { date: today(), entries: [{ teacherId: a.teacher.id, status: 'LATE' }] }))).toEqual({ added: 0, changed: 1 });
    expect(await db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.count({ where: { action: 'teacher_attendance.change' } }))).toBe(2);
    expect(await status(put('admin', '/teacher-attendance', { date: schoolDay(1), entries }))).toBe(400);
    expect(await status(put('admin', '/teacher-attendance', { date: today(), entries: [{ teacherId: b.teacher.id, status: 'PRESENT' }] }))).toBe(404);
    expect(await status(put('admin', '/teacher-attendance', { date: today(), entries: [...entries, ...entries] }))).toBe(400);
    for (const who of ['teacher', 'student', 'guardian']) expect(await status(put(who, '/teacher-attendance', { date: today(), entries }))).toBe(403);
  });

  it('lets a teacher read their own days but not tick them or read colleagues', async () => {
    const mine = await data(get('teacher', '/teacher-attendance/mine'));
    expect(mine.days).toHaveLength(1);
    expect(mine.days[0]).toMatchObject({ date: today(), status: 'LATE', source: 'MANUAL' });
    expect(mine.summary.counts.LATE).toBe(1);
    const other = await data(get('other', '/teacher-attendance/mine'));
    expect(other.days.map((row: { status: string }) => row.status)).toEqual(['EXCUSED']);
    expect(await status(get('teacher', `/teacher-attendance/day?date=${today()}`))).toBe(403);
    expect(await status(get('student', '/teacher-attendance/mine'))).toBe(403);
    expect(await status(get('admin', '/teacher-attendance/mine'))).toBe(403);
    expect(await status(get('teacher', '/teacher-attendance/mine?from=2020-01-01&to=2026-12-31'))).toBe(400);
  });

  it('gives a recap per teacher and keeps school B out of it', async () => {
    const recap = await data(get('admin', `/teacher-attendance/recap?from=${schoolDay(-1)}&to=${today()}`));
    expect(recap.teachers).toHaveLength(2);
    expect(recap.teachers.find((row: { employeeNumber: string }) => row.employeeNumber === 'G-002')).toMatchObject({ total: 1, counts: { EXCUSED: 1 } });
    const recapB = await data(get('adminB', `/teacher-attendance/day?date=${today()}`));
    expect(recapB.teachers.map((row: { fullName: string }) => row.fullName)).not.toContain('Guru Lain');
  });
});

describe('student violations', () => {
  const body = (studentId: string, extra: object = {}) => ({
    studentId, category: 'Disiplin', title: 'Terlambat masuk kelas', description: 'Tiga kali dalam seminggu (data uji).', severity: 'LIGHT', points: 5, date: schoolDay(-1), ...extra,
  });

  it('is reported by staff about their own students, never about others', async () => {
    const [ayu, , , dodi] = a.students;
    expect((await post('student', '/violations', body(ayu.id))).status).toBe(403);
    expect((await post('guardian', '/violations', body(ayu.id))).status).toBe(403);
    expect((await post('teacher', '/violations', body(ayu.id, { points: 0 }))).status).toBe(400);
    expect((await post('teacher', '/violations', body(ayu.id, { severity: 'SEVERE' }))).status).toBe(400);
    expect((await post('teacher', '/violations', body(ayu.id, { date: schoolDay(1) }))).status).toBe(400);
    // The teacher of one class cannot write about a student in a class they have nothing to do with.
    expect((await post('teacher', '/violations', body(dodi.id))).status).toBe(404);
    expect((await post('adminB', '/violations', body(ayu.id))).status).toBe(404);
    ids.violation = await created('teacher', '/violations', body(ayu.id));
    ids.heavy = await created('admin', '/violations', body(dodi.id, { title: 'Berkelahi', severity: 'HEAVY', points: 40 }));
  });

  it('shows families what concerns their own child, and no reporter name', async () => {
    const seen = async (who: string) => (await data(get(who, '/violations'))) as { id: string; reportedBy: string | null; student: { fullName: string } }[];
    expect((await seen('student')).map((row) => row.id)).toEqual([ids.violation]);
    expect((await seen('guardian')).map((row) => row.id)).toEqual([ids.violation]);
    expect((await seen('guardian'))[0].reportedBy).toBeNull();
    expect((await seen('studentB'))).toEqual([]);
    expect((await seen('adminB'))).toEqual([]);
    // The homeroom teacher also sees entries about their class; a teacher of no class sees only their own reports.
    expect((await seen('teacher')).map((row) => row.id)).toEqual([ids.violation]);
    expect(await seen('other')).toEqual([]);
    const staff = await seen('admin');
    expect(staff).toHaveLength(2);
    expect(staff.find((row) => row.id === ids.violation)?.reportedBy).toBe('Ibu Guru Contoh');
    expect(await data(get('guardian', '/violations/summary'))).toMatchObject([{ student: { fullName: 'Ayu' }, points: 5, count: 1 }]);
    const notices = (await data(get('guardian', '/notifications'))) as { title: string }[];
    expect(notices.some((item) => item.title.startsWith('Catatan pelanggaran'))).toBe(true);
  });

  it('can be corrected by its reporter while open, and closed by the homeroom teacher or an administrator', async () => {
    const [, , , dodi] = a.students;
    expect(await status(put('other', `/violations/${ids.violation}`, { ...body(a.students[0].id), studentId: undefined }))).toBe(404);
    const { studentId: _ignored, ...fields } = body(a.students[0].id, { points: 8 });
    expect(await status(put('teacher', `/violations/${ids.violation}`, fields))).toBe(200);
    expect(await status(put('student', `/violations/${ids.violation}`, fields))).toBe(403);
    expect(await status(put('adminB', `/violations/${ids.violation}`, fields))).toBe(404);

    expect(await status(post('student', `/violations/${ids.violation}/resolve`, { note: 'Selesai' }))).toBe(403);
    expect(await status(post('adminB', `/violations/${ids.violation}/resolve`, { note: 'Selesai' }))).toBe(404);
    expect(await status(post('teacher', `/violations/${ids.violation}/resolve`, { note: 'Sudah dibina (data uji)' }))).toBe(200);
    expect(await status(post('teacher', `/violations/${ids.violation}/resolve`, { note: 'Lagi' }))).toBe(400);
    expect(await status(put('teacher', `/violations/${ids.violation}`, fields))).toBe(400);

    // Calling something a mistake is for the administrator, and it stays on record.
    expect(await status(post('teacher', `/violations/${ids.heavy}/dismiss`, { note: 'Salah' }))).toBe(403);
    expect(await status(post('admin', `/violations/${ids.heavy}/dismiss`, { note: 'Salah siswa (data uji)' }))).toBe(200);
    expect((await data(get('admin', '/violations'))).find((row: { id: string }) => row.id === ids.heavy)).toMatchObject({ status: 'DISMISSED', closeNote: 'Salah siswa (data uji)' });
    expect(await db.run({ schoolId: a.schoolId }, (tx) => tx.violation.count({ where: { studentId: dodi.id } }))).toBe(1);
    expect((await data(get('admin', '/violations/summary'))).every((row: { student: { fullName: string } }) => row.student.fullName !== 'Dodi')).toBe(true);
    expect((await data(get('student', '/violations')))[0]).toMatchObject({ status: 'RESOLVED', points: 8 });
    for (const who of ['teacher', 'admin', 'student']) expect(await status(request(server()).delete(`/v1/violations/${ids.violation}`).set('Origin', ORIGIN).set('Cookie', cookies[who]))).toBe(404);
  });

  it('writes an audit entry for every change', async () => {
    const actions = (await db.run({ schoolId: a.schoolId }, (tx) => tx.auditLog.findMany({ where: { action: { startsWith: 'violation.' } }, select: { action: true } }))).map((row) => row.action);
    expect(actions.sort()).toEqual(['violation.create', 'violation.create', 'violation.dismiss', 'violation.resolve', 'violation.update']);
  });
});

describe('isolation of the new tables', () => {
  const tables = ['attendanceDevice', 'accessCredential', 'accessEvent', 'teacherAttendance', 'violation'] as const;

  it.each(tables)('%s: school B and a query with no school see none of school A', async (table) => {
    const count = (schoolId: string | undefined, where: object) => db.run({ schoolId }, (tx) => (tx as any)[table].count({ where }) as Promise<number>);
    expect(await count(a.schoolId, { schoolId: a.schoolId })).toBeGreaterThan(0);
    expect(await count(b.schoolId, { schoolId: a.schoolId })).toBe(0);
    expect(await count(undefined, {})).toBe(0);
  });

  it('refuses to write a row of school A while acting as school B', async () => {
    const reader = await db.run({ schoolId: a.schoolId }, (tx) => tx.attendanceDevice.findFirstOrThrow({ select: { id: true, createdByUserId: true } }));
    await expect(
      db.run({ schoolId: b.schoolId }, (tx) =>
        tx.violation.create({ data: { schoolId: a.schoolId, studentId: a.students[0].id, category: 'x', title: 'x', severity: 'LIGHT', points: 1, date: new Date(), reportedByUserId: reader.createdByUserId } }),
      ),
    ).rejects.toThrow();
    await expect(
      db.run({ schoolId: b.schoolId }, (tx) =>
        tx.accessEvent.create({ data: { schoolId: b.schoolId, deviceId: reader.id, eventKey: 'cross-0001', identifier: 'AAAA', direction: 'IN', occurredAt: new Date(), result: 'ACCEPTED' } }),
      ),
    ).rejects.toThrow();
  });

  it('keeps the tap log append-only for the application role', async () => {
    await expect(db.run({ schoolId: a.schoolId }, (tx) => tx.accessEvent.updateMany({ data: { effect: 'EDITED' } }))).rejects.toThrow();
    await expect(db.run({ schoolId: a.schoolId }, (tx) => tx.accessEvent.deleteMany({}))).rejects.toThrow();
  });
});
