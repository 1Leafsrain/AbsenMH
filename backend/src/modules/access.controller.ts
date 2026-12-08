// Devices, the cards they read, and the log of taps. See access.ts for what a tap does.
import { BadRequestException, Body, ConflictException, Controller, Get, Headers, HttpCode, NotFoundException, Param, Post, Query, UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Public, Roles, tenant } from '../auth/context.js';
import { Page } from '../common/http.js';
import { schoolNow } from '../common/school-time.js';
import { id, text } from '../common/schemas.js';
import { Db, type Tx } from '../database/db.js';
import type { Prisma } from '../generated/prisma/client.js';
import { hashDeviceToken, newDeviceToken, normalizeIdentifier, processTap, schoolOfToken, type TapOutcome } from './access.js';
import { issueStudentCards } from './cards.js';
import { ADMIN } from './scopes.js';

/** The school a device token names, or 401. The token itself is checked against the stored hash inside that school. */
function deviceClaim(token: string | undefined) {
  const schoolId = token ? schoolOfToken(token) : null;
  if (!token || !schoolId) throw new UnauthorizedException('Token perangkat tidak valid.');
  return { token, schoolId };
}

async function deviceOf(tx: Tx, schoolId: string, token: string) {
  const device = await tx.attendanceDevice.findFirst({ where: { schoolId, tokenHash: hashDeviceToken(token), revokedAt: null } });
  if (!device) throw new UnauthorizedException('Token perangkat tidak valid.');
  return device;
}

/** Limits count per device token, not per address: every gate may sit behind the same school router. */
const perDevice = (limit: number) => ({ default: { ttl: 60_000, limit, getTracker: (request: Record<string, any>) => String(request.headers['x-device-token']) } });

const TAP_PAST_MS = 7 * 86_400_000;
const TAP_FUTURE_MS = 5 * 60_000;
const direction = z.enum(['IN', 'OUT']);
const identifier = z.string().trim().min(4).max(64);

const deviceSchema = z
  .strictObject({
    name: text(80),
    kind: z.enum(['RFID_READER', 'FACE_TERMINAL']),
    location: text(100).optional(),
    simulated: z.boolean().default(true),
  })
  .refine((device) => device.kind === 'RFID_READER' || device.simulated, {
    path: ['simulated'],
    message: 'Terminal Face ID yang asli belum didukung: perangkatnya belum dipilih dan data biometrik anak belum diputuskan. Buat sebagai simulasi.',
  });
const simulateSchema = z.strictObject({ identifier, direction: direction.optional() });
const ingestSchema = z.strictObject({
  events: z
    .array(z.strictObject({ eventKey: z.string().trim().min(4).max(64), identifier, occurredAt: z.iso.datetime().optional(), direction: direction.optional() }))
    .min(1)
    .max(100),
});
const credentialSchema = z
  .strictObject({ kind: z.enum(['RFID_CARD', 'FACE_REF']), identifier, studentId: id.optional(), teacherId: id.optional() })
  .refine((value) => (value.studentId ? 1 : 0) + (value.teacherId ? 1 : 0) === 1, { message: 'Pilih satu siswa atau satu guru.' })
  .superRefine((value, context) => {
    const clean = normalizeIdentifier(value.kind, value.identifier);
    const shape = value.kind === 'RFID_CARD' ? /^[0-9A-F]{4,20}$/ : /^[A-Za-z0-9_-]{4,64}$/;
    if (!shape.test(clean)) {
      context.addIssue({
        code: 'custom',
        path: ['identifier'],
        message: value.kind === 'RFID_CARD' ? 'Nomor kartu berisi 4 sampai 20 karakter heksadesimal (0-9, A-F).' : 'Referensi wajah berisi 4 sampai 64 huruf, angka, - atau _.',
      });
    }
  });
const consentSchema = z.strictObject({ note: text(300) });
const eventsQuery = z.strictObject({
  cursor: id.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  result: z.enum(['ACCEPTED', 'DUPLICATE', 'UNKNOWN_CREDENTIAL', 'BLOCKED_CREDENTIAL', 'NO_CONSENT']).optional(),
});
const credentialsQuery = z.strictObject({
  cursor: id.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  studentId: id.optional(),
  teacherId: id.optional(),
  /** Part of a name, student or employee number, or card number. */
  q: z.string().trim().min(1).max(100).optional(),
  kind: z.enum(['RFID_CARD', 'FACE_REF']).optional(),
  status: z.enum(['ACTIVE', 'BLOCKED']).optional(),
  holder: z.enum(['STUDENT', 'TEACHER']).optional(),
  /** Students placed in this class now. */
  classId: id.optional(),
});

function credentialsWhere(schoolId: string, query: z.infer<typeof credentialsQuery>): Prisma.AccessCredentialWhereInput {
  const like = (value: string) => ({ contains: value, mode: 'insensitive' as const });
  return {
    AND: [
      { schoolId },
      query.studentId ? { studentId: query.studentId } : {},
      query.teacherId ? { teacherId: query.teacherId } : {},
      query.kind ? { kind: query.kind } : {},
      query.status ? { status: query.status } : {},
      query.holder === 'STUDENT' ? { studentId: { not: null } } : query.holder === 'TEACHER' ? { teacherId: { not: null } } : {},
      query.classId ? { student: { is: { classes: { some: { classId: query.classId, endDate: null } } } } } : {},
      query.q
        ? {
            OR: [
              { identifier: like(query.q) },
              { student: { is: { OR: [{ fullName: like(query.q) }, { studentNumber: like(query.q) }] } } },
              { teacher: { is: { OR: [{ fullName: like(query.q) }, { employeeNumber: like(query.q) }] } } },
            ],
          }
        : {},
    ],
  };
}

/** Most cards one download holds. */
const EXPORT_LIMIT = 10_000;
const exportQuery = credentialsQuery.omit({ cursor: true, limit: true });

const credentialView = {
  id: true, kind: true, identifier: true, status: true, consentRecordedAt: true, consentNote: true, createdAt: true,
  student: {
    select: {
      id: true, fullName: true, studentNumber: true,
      classes: { where: { endDate: null }, select: { schoolClass: { select: { name: true } } }, orderBy: { startDate: 'desc' }, take: 1 },
    },
  },
  teacher: { select: { id: true, fullName: true, employeeNumber: true } },
} satisfies Prisma.AccessCredentialSelect;

/** Response allowlist; a student carries the class they are placed in now. */
function toCredential({ student, ...row }: Prisma.AccessCredentialGetPayload<{ select: typeof credentialView }>) {
  return {
    ...row,
    student: student && { id: student.id, fullName: student.fullName, studentNumber: student.studentNumber, className: student.classes[0]?.schoolClass.name ?? null },
  };
}

const deviceView = {
  id: true, name: true, kind: true, location: true, simulated: true, lastSeenAt: true, revokedAt: true, createdAt: true,
} as const;

@Controller('devices')
export class DevicesController {
  constructor(private readonly db: Db) {}

  @Roles(...ADMIN)
  @Get()
  list(@Auth() auth: AuthContext) {
    return this.db.run(tenant(auth), (tx) =>
      tx.attendanceDevice.findMany({ where: { schoolId: tenant(auth).schoolId }, select: deviceView, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 200 }),
    );
  }

  /** The token is shown once and only its hash is kept. A lost token is replaced with POST /devices/:id/token. */
  @Roles(...ADMIN)
  @Post()
  create(@Auth() auth: AuthContext, @Body({ schema: deviceSchema }) body: z.infer<typeof deviceSchema>) {
    const scope = tenant(auth);
    const token = newDeviceToken(scope.schoolId);
    return this.db.run(scope, async (tx) => {
      const device = await tx.attendanceDevice.create({
        data: { schoolId: scope.schoolId, ...body, tokenHash: hashDeviceToken(token), createdByUserId: auth.userId },
        select: deviceView,
      });
      await audit(tx, { ...actor(auth), action: 'device.create', targetType: 'device', targetId: device.id });
      return { ...device, token };
    });
  }

  @Roles(...ADMIN)
  @Post(':id/revoke')
  @HttpCode(200)
  revoke(@Auth() auth: AuthContext, @Param('id', { schema: id }) deviceId: string) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const done = await tx.attendanceDevice.updateMany({ where: { schoolId: scope.schoolId, id: deviceId, revokedAt: null }, data: { revokedAt: new Date() } });
      if (done.count !== 1) throw new NotFoundException('Perangkat tidak ditemukan atau sudah dinonaktifkan.');
      await audit(tx, { ...actor(auth), action: 'device.revoke', targetType: 'device', targetId: deviceId });
      return { revoked: true };
    });
  }

  /**
   * A new token for an active device, for a token that was lost or may have leaked. Only the hash is stored, so the
   * old token cannot be shown again; it stops working at once and the new one is shown once.
   */
  @Roles(...ADMIN)
  @Post(':id/token')
  @HttpCode(200)
  rotateToken(@Auth() auth: AuthContext, @Param('id', { schema: id }) deviceId: string) {
    const scope = tenant(auth);
    const token = newDeviceToken(scope.schoolId);
    return this.db.run(scope, async (tx) => {
      const done = await tx.attendanceDevice.updateMany({ where: { schoolId: scope.schoolId, id: deviceId, revokedAt: null }, data: { tokenHash: hashDeviceToken(token) } });
      if (done.count !== 1) throw new NotFoundException('Perangkat tidak ditemukan atau sudah dinonaktifkan.');
      await audit(tx, { ...actor(auth), action: 'device.rotate_token', targetType: 'device', targetId: deviceId });
      return { id: deviceId, token };
    });
  }

  /** An administrator taps for a simulated device. It runs through exactly the same code as a real reader's tap. */
  @Roles(...ADMIN)
  @Post(':id/simulate-tap')
  @HttpCode(200)
  simulate(@Auth() auth: AuthContext, @Param('id', { schema: id }) deviceId: string, @Body({ schema: simulateSchema }) body: z.infer<typeof simulateSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const device = await tx.attendanceDevice.findFirst({ where: { schoolId: scope.schoolId, id: deviceId, revokedAt: null } });
      if (!device) throw new NotFoundException('Perangkat tidak ditemukan.');
      if (!device.simulated) throw new BadRequestException('Perangkat asli hanya menerima ketukan dari perangkatnya sendiri.');
      const { timezone } = await schoolNow(tx, scope.schoolId);
      const outcome = await processTap(tx, scope.schoolId, device, { eventKey: `sim-${randomUUID()}`, ...body }, timezone);
      await tx.attendanceDevice.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } });
      await audit(tx, { ...actor(auth), action: 'device.simulate_tap', targetType: 'device', targetId: device.id });
      return outcome;
    });
  }

  @Roles(...ADMIN)
  @Get('events')
  events(@Auth() auth: AuthContext, @Query({ schema: eventsQuery }) query: z.infer<typeof eventsQuery>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const rows = await tx.accessEvent.findMany({
        where: { schoolId: scope.schoolId, ...(query.result ? { result: query.result } : {}) },
        select: {
          id: true, identifier: true, direction: true, occurredAt: true, result: true, effect: true, simulated: true,
          device: { select: { name: true, kind: true } },
          student: { select: { fullName: true } },
          teacher: { select: { fullName: true } },
        },
        orderBy: [{ occurredAt: 'desc' }, { id: 'asc' }],
        take: query.limit + 1,
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      });
      const items = rows.slice(0, query.limit);
      return new Page(
        items.map(({ student, teacher, ...row }) => ({ ...row, holder: student?.fullName ?? teacher?.fullName ?? null, holderType: student ? 'STUDENT' : teacher ? 'TEACHER' : null })),
        rows.length > query.limit ? items[items.length - 1].id : null,
      );
    });
  }

  /**
   * What a real reader calls. There is no session: the device token names the school and proves the device, and
   * it is the only route besides sign-in and the admission form that works without a login. A batch lets a reader
   * that was offline send what it kept; a tap sent twice with the same key is counted once.
   */
  @Public()
  @Post('events')
  @HttpCode(200)
  @Throttle(perDevice(300))
  async ingest(@Headers('x-device-token') header: string | undefined, @Body({ schema: ingestSchema }) body: z.infer<typeof ingestSchema>) {
    const { token, schoolId } = deviceClaim(header);
    const now = Date.now();
    for (const event of body.events) {
      const at = event.occurredAt ? Date.parse(event.occurredAt) : now;
      if (at > now + TAP_FUTURE_MS || at < now - TAP_PAST_MS) throw new BadRequestException('Waktu ketukan terlalu jauh dari sekarang. Periksa jam perangkat.');
    }
    return this.db.run({ schoolId }, async (tx) => {
      const device = await deviceOf(tx, schoolId, token);
      const { timezone } = await schoolNow(tx, schoolId);
      const results: TapOutcome[] = [];
      for (const event of body.events) {
        results.push(
          await processTap(tx, schoolId, device, { eventKey: event.eventKey, identifier: event.identifier, direction: event.direction, occurredAt: event.occurredAt ? new Date(event.occurredAt) : undefined }, timezone),
        );
      }
      await tx.attendanceDevice.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } });
      return { results };
    });
  }

  /**
   * A reader or gate screen says it is still there, so the live screen can tell a quiet gate from a dead one. It
   * learns its own name and the school's name and clock, so a screen with a wrong clock still shows the school's time.
   */
  @Public()
  @Post('heartbeat')
  @HttpCode(200)
  @Throttle(perDevice(30))
  heartbeat(@Headers('x-device-token') header: string | undefined) {
    const { token, schoolId } = deviceClaim(header);
    return this.db.run({ schoolId }, async (tx) => {
      const device = await deviceOf(tx, schoolId, token);
      const school = await tx.school.findUniqueOrThrow({ where: { id: schoolId }, select: { name: true, timezone: true } });
      const now = new Date();
      await tx.attendanceDevice.update({ where: { id: device.id }, data: { lastSeenAt: now } });
      return { device: { name: device.name, location: device.location }, school: { name: school.name }, timezone: school.timezone, serverTime: now.toISOString() };
    });
  }
}

@Controller('credentials')
export class CredentialsController {
  constructor(private readonly db: Db) {}

  @Roles(...ADMIN)
  @Get()
  list(@Auth() auth: AuthContext, @Query({ schema: credentialsQuery }) query: z.infer<typeof credentialsQuery>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const rows = await tx.accessCredential.findMany({
        where: credentialsWhere(scope.schoolId, query),
        select: credentialView,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: query.limit + 1,
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      });
      const items = rows.slice(0, query.limit).map(toCredential);
      return new Page(items, rows.length > query.limit ? items[items.length - 1].id : null);
    });
  }

  /** Counts for the top of the card list, and how many active students still have no card. */
  @Roles(...ADMIN)
  @Get('summary')
  summary(@Auth() auth: AuthContext) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const groups = await tx.accessCredential.groupBy({ by: ['kind', 'status'], where: { schoolId: scope.schoolId }, _count: { _all: true } });
      const count = (kind?: string, status?: string) =>
        groups.filter((group) => (!kind || group.kind === kind) && (!status || group.status === status)).reduce((sum, group) => sum + group._count._all, 0);
      const facesWithoutConsent = await tx.accessCredential.count({ where: { schoolId: scope.schoolId, kind: 'FACE_REF', consentRecordedAt: null } });
      const studentsWithoutCard = await tx.student.count({
        where: { schoolId: scope.schoolId, status: 'ACTIVE', credentials: { none: { kind: 'RFID_CARD', status: 'ACTIVE' } } },
      });
      return {
        total: count(),
        cards: count('RFID_CARD'),
        faces: count('FACE_REF'),
        active: count(undefined, 'ACTIVE'),
        blocked: count(undefined, 'BLOCKED'),
        facesWithoutConsent,
        studentsWithoutCard,
      };
    });
  }

  /** Every card that matches the filters at once, for printing or writing the cards. Personal data, so it is audited. */
  @Roles(...ADMIN)
  @Get('export')
  export(@Auth() auth: AuthContext, @Query({ schema: exportQuery }) query: z.infer<typeof exportQuery>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const where = credentialsWhere(scope.schoolId, { ...query, limit: EXPORT_LIMIT });
      const total = await tx.accessCredential.count({ where });
      if (total > EXPORT_LIMIT) {
        throw new BadRequestException(`Ada ${total} kartu yang cocok. Persempit dengan filter kelas atau pemilik; satu unduhan memuat paling banyak ${EXPORT_LIMIT}.`);
      }
      const rows = await tx.accessCredential.findMany({ where, select: credentialView, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] });
      await audit(tx, { ...actor(auth), action: 'credential.export', targetType: 'school', targetId: scope.schoolId });
      return rows.map(toCredential);
    });
  }

  /** A card number for every active student who has no active card yet, for example after importing a new intake. */
  @Roles(...ADMIN)
  @Post('issue-missing')
  @HttpCode(200)
  issueMissing(@Auth() auth: AuthContext) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const students = await tx.student.findMany({
        where: { schoolId: scope.schoolId, status: 'ACTIVE', credentials: { none: { kind: 'RFID_CARD', status: 'ACTIVE' } } },
        select: { id: true },
      });
      const issued = await issueStudentCards(tx, { schoolId: scope.schoolId, studentIds: students.map((row) => row.id), userId: auth.userId });
      if (issued.size) await audit(tx, { ...actor(auth), action: 'credential.issue', targetType: 'school', targetId: scope.schoolId });
      return { issued: issued.size };
    });
  }

  /** A lost or broken student card: the old number stops working and the student gets a new one. */
  @Roles(...ADMIN)
  @Post(':id/replace')
  @HttpCode(200)
  replace(@Auth() auth: AuthContext, @Param('id', { schema: id }) credentialId: string) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const card = await tx.accessCredential.findFirst({
        where: { schoolId: scope.schoolId, id: credentialId, kind: 'RFID_CARD', studentId: { not: null } },
        select: { id: true, studentId: true },
      });
      if (!card) throw new NotFoundException('Kartu siswa tidak ditemukan.');
      await tx.accessCredential.updateMany({ where: { schoolId: scope.schoolId, id: card.id }, data: { status: 'BLOCKED' } });
      const issued = await issueStudentCards(tx, { schoolId: scope.schoolId, studentIds: [card.studentId!], userId: auth.userId });
      await audit(tx, { ...actor(auth), action: 'credential.replace', targetType: 'credential', targetId: card.id });
      return { identifier: issued.get(card.studentId!) ?? null };
    });
  }

  @Roles(...ADMIN)
  @Post()
  create(@Auth() auth: AuthContext, @Body({ schema: credentialSchema }) body: z.infer<typeof credentialSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      // Composite foreign keys keep a card inside the school, but a clear answer beats a database error.
      if (body.studentId && !(await tx.student.findFirst({ where: { schoolId: scope.schoolId, id: body.studentId }, select: { id: true } }))) throw new NotFoundException('Siswa tidak ditemukan.');
      if (body.teacherId && !(await tx.teacher.findFirst({ where: { schoolId: scope.schoolId, id: body.teacherId }, select: { id: true } }))) throw new NotFoundException('Guru tidak ditemukan.');
      const clean = normalizeIdentifier(body.kind, body.identifier);
      if (await tx.accessCredential.findFirst({ where: { schoolId: scope.schoolId, kind: body.kind, identifier: clean }, select: { id: true } })) {
        throw new ConflictException('Nomor ini sudah terdaftar untuk orang lain.');
      }
      const credential = await tx.accessCredential.create({
        data: { schoolId: scope.schoolId, kind: body.kind, identifier: clean, studentId: body.studentId, teacherId: body.teacherId, createdByUserId: auth.userId },
        select: { id: true, kind: true, identifier: true, status: true },
      });
      await audit(tx, { ...actor(auth), action: 'credential.create', targetType: 'credential', targetId: credential.id });
      return credential;
    });
  }

  @Roles(...ADMIN)
  @Post(':id/block')
  @HttpCode(200)
  block(@Auth() auth: AuthContext, @Param('id', { schema: id }) credentialId: string) {
    return this.setStatus(auth, credentialId, 'BLOCKED');
  }

  @Roles(...ADMIN)
  @Post(':id/unblock')
  @HttpCode(200)
  unblock(@Auth() auth: AuthContext, @Param('id', { schema: id }) credentialId: string) {
    return this.setStatus(auth, credentialId, 'ACTIVE');
  }

  /** A face reference does nothing until this is recorded: for a child, the guardian's consent. */
  @Roles(...ADMIN)
  @Post(':id/consent')
  @HttpCode(200)
  consent(@Auth() auth: AuthContext, @Param('id', { schema: id }) credentialId: string, @Body({ schema: consentSchema }) body: z.infer<typeof consentSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const done = await tx.accessCredential.updateMany({
        where: { schoolId: scope.schoolId, id: credentialId, kind: 'FACE_REF' },
        data: { consentRecordedAt: new Date(), consentNote: body.note },
      });
      if (done.count !== 1) throw new NotFoundException('Referensi wajah tidak ditemukan.');
      await audit(tx, { ...actor(auth), action: 'credential.consent', targetType: 'credential', targetId: credentialId });
      return { consent: true };
    });
  }

  @Roles(...ADMIN)
  @Post(':id/withdraw-consent')
  @HttpCode(200)
  withdraw(@Auth() auth: AuthContext, @Param('id', { schema: id }) credentialId: string) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const done = await tx.accessCredential.updateMany({
        where: { schoolId: scope.schoolId, id: credentialId, kind: 'FACE_REF' },
        data: { consentRecordedAt: null, consentNote: null },
      });
      if (done.count !== 1) throw new NotFoundException('Referensi wajah tidak ditemukan.');
      await audit(tx, { ...actor(auth), action: 'credential.consent_withdrawn', targetType: 'credential', targetId: credentialId });
      return { consent: false };
    });
  }

  private setStatus(auth: AuthContext, credentialId: string, status: 'ACTIVE' | 'BLOCKED') {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const done = await tx.accessCredential.updateMany({ where: { schoolId: scope.schoolId, id: credentialId }, data: { status } });
      if (done.count !== 1) throw new NotFoundException('Kartu tidak ditemukan.');
      await audit(tx, { ...actor(auth), action: status === 'BLOCKED' ? 'credential.block' : 'credential.unblock', targetType: 'credential', targetId: credentialId });
      return { status };
    });
  }
}
