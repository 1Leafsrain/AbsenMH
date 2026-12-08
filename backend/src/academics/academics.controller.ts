import { BadRequestException, Body, ConflictException, Controller, Delete, Get, NotFoundException, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { createAccount } from '../auth/accounts.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { day, schoolNow } from '../common/school-time.js';
import { account, date, id, text } from '../common/schemas.js';
import { Db } from '../database/db.js';
import { Prisma } from '../generated/prisma/client.js';

const yearSchema = z
  .strictObject({ name: text(40), startDate: date, endDate: date, secondSemesterStart: date.optional(), isActive: z.boolean().default(false) })
  .refine((year) => year.endDate > year.startDate, { message: 'Tanggal selesai harus setelah tanggal mulai.' })
  .refine((year) => !year.secondSemesterStart || (year.secondSemesterStart > year.startDate && year.secondSemesterStart <= year.endDate), {
    message: 'Awal semester 2 harus di dalam tahun ajaran.',
  });
const semesterSchema = z.strictObject({ secondSemesterStart: date.nullable() });
const classSchema = z.strictObject({
  academicYearId: id,
  name: text(40),
  gradeLevel: z.number().int().min(1).max(12),
  homeroomTeacherId: id.optional(),
  majorId: id.optional(),
});
/** A class stays in its academic year; the rest may be corrected. Leaving a choice out empties it. */
const classUpdateSchema = classSchema.omit({ academicYearId: true });
const enrolSchema = z.strictObject({ studentId: id });
const homeroomSchema = z.strictObject({ teacherId: id.nullable() });
const teacherSchema = z.strictObject({ employeeNumber: text(30), fullName: text(), account: account.optional() });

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
  major: { select: { id: true, code: true, name: true } },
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
      return rows.map(({ id, name, startDate, endDate, secondSemesterStart, isActive }) => ({
        id, name, startDate: day(startDate), endDate: day(endDate), secondSemesterStart: secondSemesterStart ? day(secondSemesterStart) : null, isActive,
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
        data: {
          ...body, schoolId: scope.schoolId, startDate: new Date(body.startDate), endDate: new Date(body.endDate),
          secondSemesterStart: body.secondSemesterStart ? new Date(body.secondSemesterStart) : null,
        },
      });
      await audit(tx, { ...actor(auth), action: 'academic_year.create', targetType: 'academic_year', targetId: year.id });
      return { id: year.id };
    });
  }

  /** The day semester 2 begins; attendance on the report card is counted per semester from it. */
  @Roles('SCHOOL_ADMIN')
  @Put('academic-years/:id/semester')
  setSemester(@Auth() auth: AuthContext, @Param('id', { schema: id }) yearId: string, @Body({ schema: semesterSchema }) body: z.infer<typeof semesterSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const year = await tx.academicYear.findFirst({ where: { schoolId: scope.schoolId, id: yearId }, select: { startDate: true, endDate: true } });
      if (!year) throw new NotFoundException('Tahun ajaran tidak ditemukan.');
      const start = body.secondSemesterStart ? new Date(body.secondSemesterStart) : null;
      if (start && (start <= year.startDate || start > year.endDate)) throw new BadRequestException('Awal semester 2 harus di dalam tahun ajaran.');
      await tx.academicYear.updateMany({ where: { schoolId: scope.schoolId, id: yearId }, data: { secondSemesterStart: start } });
      await audit(tx, { ...actor(auth), action: 'academic_year.semester', targetType: 'academic_year', targetId: yearId });
      return { saved: true };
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

  @Roles('SCHOOL_ADMIN')
  @Put('classes/:id')
  replaceClass(
    @Auth() auth: AuthContext,
    @Param('id', { schema: id }) classId: string,
    @Body({ schema: classUpdateSchema }) body: z.infer<typeof classUpdateSchema>,
  ) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const updated = await tx.schoolClass.update({
        where: { schoolId_id: { schoolId: scope.schoolId, id: classId } },
        data: { ...body, homeroomTeacherId: body.homeroomTeacherId ?? null, majorId: body.majorId ?? null },
        select: classView,
      });
      await audit(tx, { ...actor(auth), action: 'class.update', targetType: 'class', targetId: classId });
      return toClass(updated);
    });
  }

  /** Names the homeroom teacher, who keeps the class's daily roll call; null leaves the class without one. */
  @Roles('SCHOOL_ADMIN')
  @Put('classes/:id/homeroom')
  setHomeroom(@Auth() auth: AuthContext, @Param('id', { schema: id }) classId: string, @Body({ schema: homeroomSchema }) body: z.infer<typeof homeroomSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      if (body.teacherId && !(await tx.teacher.findFirst({ where: { schoolId: scope.schoolId, id: body.teacherId }, select: { id: true } }))) {
        throw new NotFoundException('Guru tidak ditemukan.');
      }
      const { count } = await tx.schoolClass.updateMany({ where: { schoolId: scope.schoolId, id: classId }, data: { homeroomTeacherId: body.teacherId } });
      if (!count) throw new NotFoundException('Kelas tidak ditemukan.');
      await audit(tx, { ...actor(auth), action: 'class.homeroom', targetType: 'class', targetId: classId });
      const updated = await tx.schoolClass.findFirstOrThrow({ where: { schoolId: scope.schoolId, id: classId }, select: classView });
      return toClass(updated);
    });
  }

  /** Only a class that was never used can go; anything with history stays. */
  @Roles('SCHOOL_ADMIN')
  @Delete('classes/:id')
  async removeClass(@Auth() auth: AuthContext, @Param('id', { schema: id }) classId: string) {
    const scope = tenant(auth);
    try {
      return await this.db.run(scope, async (tx) => {
        const { count } = await tx.schoolClass.deleteMany({ where: { schoolId: scope.schoolId, id: classId } });
        if (!count) throw new NotFoundException('Kelas tidak ditemukan.');
        await audit(tx, { ...actor(auth), action: 'class.delete', targetType: 'class', targetId: classId });
        return { deleted: true };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new ConflictException('Kelas ini sudah punya riwayat siswa, jadwal, materi, atau ujian sehingga tidak dapat dihapus.');
      }
      throw error;
    }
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
      const { today } = await schoolNow(tx, schoolId);
      if (current) await tx.classStudent.update({ where: { id: current.id }, data: { endDate: today } });
      await tx.classStudent.create({ data: { schoolId, classId, studentId: student.id, startDate: today } });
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
