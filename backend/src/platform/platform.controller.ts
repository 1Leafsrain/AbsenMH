import { Body, Controller, Get, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { createAccount } from '../auth/accounts.js';
import { actor, Auth, type AuthContext, PlatformAdmin } from '../auth/context.js';
import { account, id, text } from '../common/schemas.js';
import { ISSUED_MINUTES, RecoveryService } from '../auth/recovery.service.js';
import { Db, setScope } from '../database/db.js';

const createSchema = z.strictObject({
  code: z.string().trim().toUpperCase().pipe(z.string().regex(/^[A-Z0-9-]{2,20}$/, 'Kode 2-20 huruf atau angka.')),
  name: text(),
  address: text(300).optional(),
  admin: account.extend({ fullName: text() }),
});
const updateSchema = z.strictObject({
  name: text().optional(),
  address: text(300).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
});

/** Platform operators manage schools. They do not get access to data inside a school. */
@PlatformAdmin()
@Controller('platform/schools')
export class PlatformController {
  constructor(
    private readonly db: Db,
    private readonly recovery: RecoveryService,
  ) {}

  @Get()
  list() {
    return this.db.global.school.findMany({ orderBy: { name: 'asc' } });
  }

  @Post()
  create(@Auth() auth: AuthContext, @Body({ schema: createSchema }) body: z.infer<typeof createSchema>) {
    const { admin, ...data } = body;
    return this.db.run({ userId: auth.userId }, async (tx) => {
      const school = await tx.school.create({ data });
      await setScope(tx, { schoolId: school.id, userId: auth.userId });
      await createAccount(tx, school.id, 'SCHOOL_ADMIN', admin);
      await audit(tx, { ...actor(auth), schoolId: school.id, action: 'school.create', targetType: 'school', targetId: school.id });
      return school;
    });
  }

  @Patch(':id')
  update(
    @Auth() auth: AuthContext,
    @Param('id', { schema: id }) schoolId: string,
    @Body({ schema: updateSchema }) body: z.infer<typeof updateSchema>,
  ) {
    return this.db.run({ schoolId, userId: auth.userId }, async (tx) => {
      const school = await tx.school.update({ where: { id: schoolId }, data: body });
      await audit(tx, { ...actor(auth), schoolId, action: 'school.update', targetType: 'school', targetId: schoolId });
      return school;
    });
  }

  /** For a school whose only administrator is locked out. Only administrators of that school, and the link is shown once. */
  @Post(':id/admins/:userId/reset-password-link')
  issueAdminLink(
    @Auth() auth: AuthContext,
    @Param('id', { schema: id }) schoolId: string,
    @Param('userId', { schema: id }) userId: string,
  ) {
    return this.db.run({ schoolId, userId: auth.userId }, async (tx) => {
      const admin = await tx.membership.findFirst({ where: { schoolId, userId, role: 'SCHOOL_ADMIN' }, select: { id: true } });
      if (!admin) throw new NotFoundException('Administrator sekolah tidak ditemukan.');
      const link = await this.recovery.issue(tx, userId, ISSUED_MINUTES, auth.userId);
      await audit(tx, { ...actor(auth), schoolId, action: 'account.reset_link_issued', targetType: 'user', targetId: userId });
      return link;
    });
  }
}
