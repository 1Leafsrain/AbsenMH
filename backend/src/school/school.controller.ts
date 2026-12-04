import { Body, Controller, Get, Patch } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { actor, Auth, type AuthContext, Roles, tenant } from '../auth/context.js';
import { text } from '../common/schemas.js';
import { Db } from '../database/db.js';

const profileSchema = z.strictObject({ name: text().optional(), address: text(300).optional(), motto: text(200).optional() });

@Controller('school')
export class SchoolController {
  constructor(private readonly db: Db) {}

  @Roles('SCHOOL_ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN')
  @Get('profile')
  profile(@Auth() auth: AuthContext) {
    return this.db.global.school.findUniqueOrThrow({ where: { id: tenant(auth).schoolId } });
  }

  @Roles('SCHOOL_ADMIN')
  @Patch('profile')
  update(@Auth() auth: AuthContext, @Body({ schema: profileSchema }) body: z.infer<typeof profileSchema>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const school = await tx.school.update({ where: { id: scope.schoolId }, data: body });
      await audit(tx, { ...actor(auth), action: 'school.profile.update', targetType: 'school', targetId: school.id });
      return school;
    });
  }

  @Roles('SCHOOL_ADMIN')
  @Get('summary')
  summary(@Auth() auth: AuthContext) {
    const scope = tenant(auth);
    const where = { schoolId: scope.schoolId };
    return this.db.run(scope, async (tx) => ({
      activeStudents: await tx.student.count({ where: { ...where, status: 'ACTIVE' } }),
      teachers: await tx.teacher.count({ where }),
      guardians: await tx.guardian.count({ where }),
      classes: await tx.schoolClass.count({ where: { ...where, academicYear: { isActive: true } } }),
    }));
  }

  @Roles('SCHOOL_ADMIN')
  @Get('audit-logs')
  auditLogs(@Auth() auth: AuthContext) {
    const scope = tenant(auth);
    return this.db.run(scope, (tx) =>
      tx.auditLog.findMany({ where: { schoolId: scope.schoolId }, orderBy: { createdAt: 'desc' }, take: 100 }),
    );
  }
}
