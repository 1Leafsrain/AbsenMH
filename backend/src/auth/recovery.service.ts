import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { audit } from '../audit/audit.js';
import { loadConfig } from '../config.js';
import { Db, setScope, type Tx } from '../database/db.js';
import { hashPassword, hashToken, newToken } from './password.js';

const SELF_SERVICE_MINUTES = 30;
export const ISSUED_MINUTES = 60;
export const RESET_PATH = '/reset-sandi';

/**
 * Choosing a new password through a single-use link. No e-mail or messaging provider has been chosen yet (open
 * decision 13), so a link is delivered in only two ways: an administrator issues it and hands it over, or, outside
 * production, the API prints it to its own console so the flow can be tried.
 */
@Injectable()
export class RecoveryService {
  private readonly log = new Logger('PasswordReset');

  constructor(private readonly db: Db) {}

  /** Makes a link and cancels the ones that were still open. The token is only ever shown to the caller. */
  async issue(tx: Tx, userId: string, minutes: number, createdByUserId?: string) {
    await tx.passwordReset.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });
    const token = newToken();
    const expiresAt = new Date(Date.now() + minutes * 60_000);
    await tx.passwordReset.create({ data: { userId, tokenHash: hashToken(token), expiresAt, createdByUserId } });
    return { token, path: `${RESET_PATH}?token=${token}`, expiresAt };
  }

  /**
   * Puts the transaction in the person's school when they belong to exactly one, so that school's administrators
   * can see the entry. With several schools (or none) the entry has no school and only operators can read it.
   */
  private async schoolOf(tx: Tx, userId: string): Promise<string | null> {
    await setScope(tx, { userId });
    const memberships = await tx.membership.findMany({ where: { userId }, select: { schoolId: true }, take: 2 });
    if (memberships.length !== 1) return null;
    await setScope(tx, { schoolId: memberships[0].schoolId, userId });
    return memberships[0].schoolId;
  }

  /** Always answers the same, so the form cannot be used to find out which e-mail addresses have accounts. */
  async request(emailAddress: string, meta: { requestId?: string; ip?: string }) {
    await this.db.run({}, async (tx) => {
      const user = await tx.user.findUnique({ where: { email: emailAddress }, select: { id: true, status: true } });
      if (!user || user.status !== 'ACTIVE') {
        await audit(tx, { ...meta, action: 'auth.reset_requested', result: 'failure' });
        return;
      }
      const link = await this.issue(tx, user.id, SELF_SERVICE_MINUTES);
      const schoolId = await this.schoolOf(tx, user.id);
      await audit(tx, { ...meta, schoolId, actorUserId: user.id, action: 'auth.reset_requested' });
      this.deliver(emailAddress, link.path);
    });
    return { accepted: true };
  }

  async reset(token: string, newPassword: string, meta: { requestId?: string; ip?: string }) {
    const passwordHash = await hashPassword(newPassword);
    // Answered after the transaction: throwing inside it would roll back the audit entry of a failed try.
    const done = await this.db.run({}, async (tx) => {
      // One statement claims the link, so two requests with the same token cannot both succeed.
      const claimed = await tx.passwordReset.updateManyAndReturn({
        where: { tokenHash: hashToken(token), usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
        select: { userId: true },
      });
      if (claimed.length !== 1) {
        await audit(tx, { ...meta, action: 'auth.reset_completed', result: 'failure' });
        return false;
      }
      const { userId } = claimed[0];
      await tx.user.update({ where: { id: userId }, data: { passwordHash } });
      await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      const schoolId = await this.schoolOf(tx, userId);
      await audit(tx, { ...meta, schoolId, actorUserId: userId, action: 'auth.reset_completed' });
      return true;
    });
    if (!done) throw new BadRequestException('Tautan tidak berlaku atau sudah kedaluwarsa. Minta tautan baru.');
    return { changed: true };
  }

  /** Development only: production never writes a reset link to a log. */
  private deliver(emailAddress: string, path: string) {
    if (loadConfig().production) return;
    this.log.warn(`[pengembangan] Tautan reset untuk ${emailAddress}: ${loadConfig().webOrigins[0]}${path}`);
  }
}
