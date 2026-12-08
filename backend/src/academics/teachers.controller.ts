// The school's teachers: the list, adding one by hand or many from the Excel template, and correcting a teacher's
// number or name. Teachers' own attendance is not kept here: the state has its own system for it (ADR 0014).
import { BadRequestException, Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Put } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { createAccount } from '../auth/accounts.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { hashPassword } from '../auth/password.js';
import { account, email, id, text } from '../common/schemas.js';
import { Db } from '../database/db.js';

/** Hashing a password takes about 0.1 s, so one file is kept to a size that answers within seconds. */
export const MAX_TEACHER_ROWS = 300;

const teacherSchema = z.strictObject({ employeeNumber: text(30), fullName: text(), account: account.optional() });
const teacherUpdateSchema = z.strictObject({ employeeNumber: text(30), fullName: text() });
const importSchema = z.strictObject({
  rows: z
    .array(
      z.strictObject({
        employeeNumber: z.string().trim().max(100),
        fullName: z.string().trim().max(300),
        email: z.string().trim().max(300).optional(),
      }),
    )
    .min(1)
    .max(MAX_TEACHER_ROWS, `Maksimal ${MAX_TEACHER_ROWS} baris per impor.`),
});

const teacherView = { id: true, employeeNumber: true, fullName: true } as const;

// No 0/O, 1/l/I: initial passwords are read off paper and typed by hand.
const READABLE = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** 14 characters from 56: about 81 bits, well past what the sign-in rate limit lets anyone try. */
export const initialPassword = () => Array.from({ length: 14 }, () => READABLE[randomInt(READABLE.length)]).join('');

@Controller('teachers')
export class TeachersController {
  constructor(private readonly db: Db) {}

  /** Every teacher with their sign-in e-mail, if any, and the classes they are homeroom teacher of this year. */
  @Roles('SCHOOL_ADMIN')
  @Get()
  list(@Auth() auth: AuthContext) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const teachers = await tx.teacher.findMany({
        where: { schoolId: scope.schoolId },
        select: {
          ...teacherView,
          user: { select: { email: true } },
          classes: { where: { academicYear: { isActive: true } }, select: { name: true }, orderBy: { name: 'asc' } },
        },
        orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      });
      return teachers.map(({ user, classes, ...teacher }) => ({ ...teacher, email: user?.email ?? null, homeroomOf: classes.map((row) => row.name) }));
    });
  }

  @Roles('SCHOOL_ADMIN')
  @Post()
  create(@Auth() auth: AuthContext, @Body({ schema: teacherSchema }) body: z.infer<typeof teacherSchema>) {
    const scope = tenant(auth);
    const { account: login, ...data } = body;
    return this.db.run(scope, async (tx) => {
      const userId = login ? await createAccount(tx, scope.schoolId, 'TEACHER', { ...login, fullName: data.fullName }) : undefined;
      const teacher = await tx.teacher.create({ data: { ...data, userId, schoolId: scope.schoolId }, select: teacherView });
      await audit(tx, { ...actor(auth), action: 'teacher.create', targetType: 'teacher', targetId: teacher.id });
      return teacher;
    });
  }

  /** Corrects the number or name. The sign-in account, if any, takes the new name too. */
  @Roles('SCHOOL_ADMIN')
  @Put(':id')
  update(@Auth() auth: AuthContext, @Param('id', { schema: id }) teacherId: string, @Body({ schema: teacherUpdateSchema }) body: z.infer<typeof teacherUpdateSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const found = await tx.teacher.findFirst({ where: { schoolId: scope.schoolId, id: teacherId }, select: { id: true, userId: true } });
      if (!found) throw new NotFoundException('Guru tidak ditemukan.');
      // A number another teacher already has ends as 409 through the unique index.
      const teacher = await tx.teacher.update({ where: { id: found.id }, data: body, select: teacherView });
      if (found.userId) await tx.user.update({ where: { id: found.userId }, data: { fullName: body.fullName } });
      await audit(tx, { ...actor(auth), action: 'teacher.update', targetType: 'teacher', targetId: teacher.id });
      return teacher;
    });
  }

  /**
   * Adds the teachers of the Excel template: all rows or none. A row with an e-mail also gets a sign-in account with
   * an initial password, returned once in this answer for the administrator to hand over, and stored only as a hash.
   */
  @Roles('SCHOOL_ADMIN')
  @Post('import')
  @HttpCode(200)
  import(@Auth() auth: AuthContext, @Body({ schema: importSchema }) { rows }: z.infer<typeof importSchema>) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      const numbers = rows.map((row) => row.employeeNumber);
      const emails = rows.map((row) => row.email?.toLowerCase()).filter((value): value is string => !!value);
      const takenNumbers = new Set(
        (await tx.teacher.findMany({ where: { schoolId, employeeNumber: { in: numbers } }, select: { employeeNumber: true } })).map((row) => row.employeeNumber),
      );
      // Users are platform-wide: an e-mail used by any account cannot sign up again (see createAccount).
      const takenEmails = new Set((await tx.user.findMany({ where: { email: { in: emails } }, select: { email: true } })).map((row) => row.email));

      const problems: string[] = [];
      const seenNumbers = new Set<string>();
      const seenEmails = new Set<string>();
      const ready = rows.map((row, index) => {
        const fail = (reason: string) => problems.push(`Baris ${index + 1}: ${reason}`);
        if (!row.employeeNumber || row.employeeNumber.length > 30) fail('NIP / nomor pegawai wajib diisi, maksimal 30 karakter.');
        else if (seenNumbers.has(row.employeeNumber)) fail(`NIP ${row.employeeNumber} muncul dua kali.`);
        else if (takenNumbers.has(row.employeeNumber)) fail(`NIP ${row.employeeNumber} sudah terdaftar.`);
        seenNumbers.add(row.employeeNumber);
        if (!row.fullName || row.fullName.length > 150) fail('Nama wajib diisi, maksimal 150 karakter.');
        let address: string | null = null;
        if (row.email) {
          const parsed = email.safeParse(row.email);
          if (!parsed.success) fail(`Email "${row.email}" tidak valid.`);
          else if (seenEmails.has(parsed.data)) fail(`Email ${parsed.data} muncul dua kali.`);
          else if (takenEmails.has(parsed.data)) fail(`Email ${parsed.data} sudah dipakai akun lain.`);
          else address = parsed.data;
          if (parsed.success) seenEmails.add(parsed.data);
        }
        return { employeeNumber: row.employeeNumber, fullName: row.fullName, email: address };
      });
      if (problems.length) throw new BadRequestException({ message: problems.slice(0, 20) });

      // Hashed side by side: one at a time would take a tenth of a second per teacher.
      const withAccount = ready.filter((row) => row.email);
      const passwords = withAccount.map(() => initialPassword());
      const hashes = await Promise.all(passwords.map((password) => hashPassword(password)));
      const users = withAccount.length
        ? await tx.user.createManyAndReturn({
            data: withAccount.map((row, index) => ({ email: row.email!, fullName: row.fullName, passwordHash: hashes[index] })),
            select: { id: true, email: true },
          })
        : [];
      await tx.membership.createMany({ data: users.map((user) => ({ schoolId, userId: user.id, role: 'TEACHER' as const })) });
      const userByEmail = new Map(users.map((user) => [user.email, user.id]));
      const passwordByEmail = new Map(withAccount.map((row, index) => [row.email!, passwords[index]]));

      await tx.teacher.createMany({
        data: ready.map((row) => ({ schoolId, employeeNumber: row.employeeNumber, fullName: row.fullName, userId: row.email ? userByEmail.get(row.email) : null })),
      });
      // The passwords are not part of the audit entry, nor of any log.
      await audit(tx, { ...actor(auth), action: 'teacher.import', targetType: 'school', targetId: schoolId });
      return {
        created: ready.length,
        accounts: users.length,
        teachers: ready.map((row) => ({
          employeeNumber: row.employeeNumber,
          fullName: row.fullName,
          email: row.email,
          initialPassword: row.email ? passwordByEmail.get(row.email)! : null,
        })),
      };
    });
  }
}
