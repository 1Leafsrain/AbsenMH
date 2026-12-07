// What a school administrator can do for the people of their own school who are locked out: see which accounts exist,
// hand over a password reset link, and clear a lost second step. Every action is audited.
import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { Page } from '../common/http.js';
import { id } from '../common/schemas.js';
import { Db } from '../database/db.js';
import { ADMIN } from '../modules/scopes.js';
import { actor, Auth, type AuthContext, Roles, tenant } from './context.js';
import { MfaService } from './mfa.service.js';
import { ISSUED_MINUTES, RecoveryService } from './recovery.service.js';

const listQuery = z.strictObject({
  cursor: id.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  q: z.string().trim().min(1).max(100).optional(),
});
const userParam = z.uuid();

@Controller('accounts')
export class AccountsController {
  constructor(
    private readonly db: Db,
    private readonly recovery: RecoveryService,
    private readonly mfa: MfaService,
  ) {}

  @Roles(...ADMIN)
  @Get()
  list(@Auth() auth: AuthContext, @Query({ schema: listQuery }) query: z.infer<typeof listQuery>) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      const rows = await tx.membership.findMany({
        where: {
          schoolId: scope.schoolId,
          ...(query.q
            ? { user: { OR: [{ email: { contains: query.q, mode: 'insensitive' } }, { fullName: { contains: query.q, mode: 'insensitive' } }] } }
            : {}),
        },
        select: {
          id: true,
          role: true,
          user: { select: { id: true, email: true, fullName: true, status: true, mfa: { select: { confirmedAt: true } } } },
        },
        orderBy: [{ user: { fullName: 'asc' } }, { id: 'asc' }],
        take: query.limit + 1,
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      });
      const items = rows.slice(0, query.limit);
      return new Page(
        items.map((row) => ({
          membershipId: row.id,
          userId: row.user.id,
          email: row.user.email,
          fullName: row.user.fullName,
          role: row.role,
          status: row.user.status,
          mfaEnabled: !!row.user.mfa?.confirmedAt,
        })),
        rows.length > query.limit ? items[items.length - 1].id : null,
      );
    });
  }

  /** The link is shown once, to the administrator, who hands it to the person. It stops working after an hour. */
  @Roles(...ADMIN)
  @Post(':userId/reset-password-link')
  issueLink(@Auth() auth: AuthContext, @Param('userId', { schema: userParam }) userId: string) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      await this.member(tx, auth, userId);
      const link = await this.recovery.issue(tx, userId, ISSUED_MINUTES, auth.userId);
      await audit(tx, { ...actor(auth), action: 'account.reset_link_issued', targetType: 'user', targetId: userId });
      return link;
    });
  }

  /** For a lost phone. The person signs in with the password and, where required, sets the second step up again. */
  @Roles(...ADMIN)
  @Post(':userId/reset-mfa')
  resetMfa(@Auth() auth: AuthContext, @Param('userId', { schema: userParam }) userId: string) {
    const scope = tenant(auth);
    return this.db.run(scope, async (tx) => {
      await this.member(tx, auth, userId);
      await this.mfa.clear(tx, userId);
      await audit(tx, { ...actor(auth), action: 'account.mfa_reset', targetType: 'user', targetId: userId });
      return { reset: true };
    });
  }

  /** Only people with a membership in the administrator's own school, and never the administrator themselves. */
  private async member(tx: Parameters<MfaService['clear']>[0], auth: AuthContext, userId: string) {
    if (userId === auth.userId) throw new BadRequestException('Untuk akun Anda sendiri, gunakan Pengaturan Akun.');
    const found = await tx.membership.findFirst({ where: { schoolId: tenant(auth).schoolId, userId }, select: { id: true } });
    if (!found) throw new NotFoundException('Akun tidak ditemukan di sekolah ini.');
  }
}
