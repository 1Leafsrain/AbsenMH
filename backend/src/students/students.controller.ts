import { Body, Controller, Get, HttpCode, NotFoundException, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { id } from '../common/schemas.js';
import { Db } from '../database/db.js';
import {
  type CreateGuardian,
  createGuardianSchema,
  type CreateStudent,
  createStudentSchema,
  type ImportStudents,
  importSchema,
  type ListStudents,
  listStudentsSchema,
  photoSchema,
  type UpdateStudent,
  updateStudentSchema,
} from './students.schemas.js';
import { studentSummary, StudentsService, toStudent } from './students.service.js';

@Controller('students')
export class StudentsController {
  constructor(private readonly students: StudentsService) {}

  @Roles('SCHOOL_ADMIN', 'TEACHER')
  @Get()
  list(@Auth() auth: AuthContext, @Query({ schema: listStudentsSchema }) query: ListStudents) {
    return this.students.list(auth, query);
  }

  @Roles('SCHOOL_ADMIN')
  @Post()
  create(@Auth() auth: AuthContext, @Body({ schema: createStudentSchema }) body: CreateStudent) {
    return this.students.create(auth, body);
  }

  @Roles('SCHOOL_ADMIN')
  @Post('import')
  @HttpCode(200)
  import(@Auth() auth: AuthContext, @Body({ schema: importSchema }) body: ImportStudents) {
    return this.students.import(auth, body);
  }

  @Roles('SCHOOL_ADMIN')
  @Put(':id/photo')
  photo(
    @Auth() auth: AuthContext,
    @Param('id', { schema: id }) studentId: string,
    @Body({ schema: photoSchema }) body: { fileId: string | null },
  ) {
    return this.students.setPhoto(auth, studentId, body.fileId);
  }

  @Roles('SCHOOL_ADMIN', 'TEACHER')
  @Get(':id')
  get(@Auth() auth: AuthContext, @Param('id', { schema: id }) studentId: string) {
    return this.students.get(auth, studentId);
  }

  @Roles('SCHOOL_ADMIN')
  @Patch(':id')
  update(
    @Auth() auth: AuthContext,
    @Param('id', { schema: id }) studentId: string,
    @Body({ schema: updateStudentSchema }) body: UpdateStudent,
  ) {
    return this.students.update(auth, studentId, body);
  }

  @Roles('SCHOOL_ADMIN', 'TEACHER')
  @Get(':id/guardians')
  guardians(@Auth() auth: AuthContext, @Param('id', { schema: id }) studentId: string) {
    return this.students.guardians(auth, studentId);
  }

  @Roles('SCHOOL_ADMIN')
  @Post(':id/guardians')
  addGuardian(
    @Auth() auth: AuthContext,
    @Param('id', { schema: id }) studentId: string,
    @Body({ schema: createGuardianSchema }) body: CreateGuardian,
  ) {
    return this.students.addGuardian(auth, studentId, body);
  }
}

/** Self-service views for guardians and students. */
@Controller()
export class FamilyController {
  constructor(
    private readonly students: StudentsService,
    private readonly db: Db,
  ) {}

  @Roles('GUARDIAN')
  @Get('guardians/me/children')
  children(@Auth() auth: AuthContext) {
    return this.own(auth, { guardians: { some: { guardian: { userId: auth.userId } } } });
  }

  @Roles('GUARDIAN')
  @Get('guardians/me/children/:studentId')
  child(@Auth() auth: AuthContext, @Param('studentId', { schema: id }) studentId: string) {
    return this.students.get(auth, studentId);
  }

  @Roles('STUDENT')
  @Get('me/student')
  async me(@Auth() auth: AuthContext) {
    const [student] = await this.own(auth, { userId: auth.userId });
    if (!student) throw new NotFoundException('Profil siswa belum terhubung.');
    return student;
  }

  private own(auth: AuthContext, filter: { userId: string } | { guardians: { some: { guardian: { userId: string } } } }) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const rows = await tx.student.findMany({
        where: { schoolId: scope.schoolId, ...filter },
        select: studentSummary,
        orderBy: { fullName: 'asc' },
      });
      return rows.map(toStudent);
    });
  }
}
