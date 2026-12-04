import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { createAccount } from '../auth/accounts.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { account, date, id, text } from '../common/schemas.js';
import { Db } from '../database/db.js';
import type { Prisma } from '../generated/prisma/client.js';

const yearSchema = z
  .strictObject({ name: text(40), startDate: date, endDate: date, isActive: z.boolean().default(false) })
  .refine((year) => year.endDate > year.startDate, { message: 'Tanggal selesai harus setelah tanggal mulai.' });
const classSchema = z.strictObject({
  academicYearId: id,
  name: text(40),
  gradeLevel: z.number().int().min(1).max(12),
  homeroomTeacherId: id.optional(),
});
const enrolSchema = z.strictObject({ studentId: id });
const teacherSchema = z.strictObject({ employeeNumber: text(30), fullName: text(), account: account.optional() });

const day = (value: Date) => value.toISOString().slice(0, 10);

/** Teachers see only the classes they are homeroom teacher of. */
function visibleClasses(auth: AuthContext): Prisma.SchoolClassWhereInput {
  const { schoolId } = tenant(auth);
  return auth.membership?.role === 'SCHOOL_ADMIN' ? { schoolId } : { schoolId, homeroomTeacher: { userId: auth.userId } };
}

const classView = {
  id: true,
  name: true,
  gradeLevel: true,
  academicYear: { select: { id: true, name: true, isActive: true } },
  homeroomTeacher: { select: { id: true, fullName: true } },
  _count: { select: { students: { where: { endDate: null } } } },
} satisfies Prisma.SchoolClassSelect;

function toClass({ _count, ...row }: Prisma.SchoolClassGetPayload<{ select: typeof classView }>) {
  return { ...row, studentCount: _count.students };
}

@Controller()
export class AcademicsController {
  constructor(private readonly db: Db) {}

  @Roles('SCHOOL_ADMIN', 'TEACHER')
  @Get('academic-years')
  years(@Auth() auth: AuthContext) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const rows = await tx.academicYear.findMany({ where: { schoolId: scope.schoolId }, orderBy: { startDate: 'desc' } });
      return rows.map(({ id, name, startDate, endDate, isActive }) => ({
        id, name, startDate: day(startDate), endDate: day(endDate), isActive,
      }));
    });
  }

  @Roles('SCHOOL_ADMIN')
  @Post('academic-years')
  createYear(@Auth() auth: AuthContext, @Body({ schema: yearSchema }) body: z.infer<typeof yearSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      if (body.isActive) {
        await tx.academicYear.updateMany({ where: { schoolId: scope.schoolId, isActive: true }, data: { isActive: false } });
      }
      const year = await tx.academicYear.create({
        data: { ...body, schoolId: scope.schoolId, startDate: new Date(body.startDate), endDate: new Date(body.endDate) },
      });
      await audit(tx, { ...actor(auth), action: 'academic_year.create', targetType: 'academic_year', targetId: year.id });
      return { id: year.id };
    });
  }

  @Roles('SCHOOL_ADMIN', 'TEACHER')
  @Get('classes')
  classes(@Auth() auth: AuthContext) {
    return this.db.run(tenant(auth), async (tx) => {
      const rows = await tx.schoolClass.findMany({
        where: visibleClasses(auth),
        select: classView,
        orderBy: [{ gradeLevel: 'asc' }, { name: 'asc' }],
      });
      return rows.map(toClass);
    });
  }

  @Roles('SCHOOL_ADMIN')
  @Post('classes')
  createClass(@Auth() auth: AuthContext, @Body({ schema: classSchema }) body: z.infer<typeof classSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const created = await tx.schoolClass.create({ data: { ...body, schoolId: scope.schoolId }, select: classView });
      await audit(tx, { ...actor(auth), action: 'class.create', targetType: 'class', targetId: created.id });
      return toClass(created);
    });
  }

  @Roles('SCHOOL_ADMIN', 'TEACHER')
  @Get('classes/:id')
  classDetail(@Auth() auth: AuthContext, @Param('id', { schema: id }) classId: string) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const found = await tx.schoolClass.findFirst({ where: { AND: [visibleClasses(auth), { id: classId }] }, select: classView });
      if (!found) throw new NotFoundException('Kelas tidak ditemukan.');
      const enrolments = await tx.classStudent.findMany({
        where: { schoolId: scope.schoolId, classId, endDate: null },
        select: { student: { select: { id: true, fullName: true, studentNumber: true } } },
        orderBy: { student: { fullName: 'asc' } },
      });
      return { ...toClass(found), students: enrolments.map((row) => row.student) };
    });
  }

  /** Moves a student into a class and closes the previous membership, keeping history. */
  @Roles('SCHOOL_ADMIN')
  @Post('classes/:id/students')
  enrol(
    @Auth() auth: AuthContext,
    @Param('id', { schema: id }) classId: string,
    @Body({ schema: enrolSchema }) body: z.infer<typeof enrolSchema>,
  ) {
    const scope = tenant(auth);
    const { schoolId } = scope;
    return this.db.run(scope, async (tx) => {
      const target = await tx.schoolClass.findUnique({ where: { schoolId_id: { schoolId, id: classId } } });
      if (!target) throw new NotFoundException('Kelas tidak ditemukan.');
      const student = await tx.student.findUnique({ where: { schoolId_id: { schoolId, id: body.studentId } } });
      if (!student) throw new NotFoundException('Siswa tidak ditemukan.');
      if (student.status !== 'ACTIVE') throw new BadRequestException('Hanya siswa aktif yang dapat ditempatkan.');
      const current = await tx.classStudent.findFirst({ where: { schoolId, studentId: student.id, endDate: null } });
      if (current?.classId === classId) return { enrolled: true };
      if (current) await tx.classStudent.update({ where: { id: current.id }, data: { endDate: new Date() } });
      await tx.classStudent.create({ data: { schoolId, classId, studentId: student.id } });
      await audit(tx, { ...actor(auth), action: 'class.enrol', targetType: 'student', targetId: student.id });
      return { enrolled: true };
    });
  }

  @Roles('SCHOOL_ADMIN')
  @Get('teachers')
  teachers(@Auth() auth: AuthContext) {
    const scope = tenant(auth);
    return this.db.run(scope, (tx) =>
      tx.teacher.findMany({
        where: { schoolId: scope.schoolId },
        select: { id: true, employeeNumber: true, fullName: true },
        orderBy: { fullName: 'asc' },
      }),
    );
  }

  @Roles('SCHOOL_ADMIN')
  @Post('teachers')
  createTeacher(@Auth() auth: AuthContext, @Body({ schema: teacherSchema }) body: z.infer<typeof teacherSchema>) {
    const scope = tenant(auth);
    const { account: login, ...data } = body;
    return this.db.run(scope, async (tx) => {
      const userId = login
        ? await createAccount(tx, scope.schoolId, 'TEACHER', { ...login, fullName: data.fullName })
        : undefined;
      const teacher = await tx.teacher.create({
        data: { ...data, userId, schoolId: scope.schoolId },
        select: { id: true, employeeNumber: true, fullName: true },
      });
      await audit(tx, { ...actor(auth), action: 'teacher.create', targetType: 'teacher', targetId: teacher.id });
      return teacher;
    });
  }
}
