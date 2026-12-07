import { BadRequestException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { audit } from '../audit/audit.js';
import { loadConfig } from '../config.js';
import { Db, setScope, type Tx } from '../database/db.js';
import { actor, type ActiveMembership, type AuthContext } from './context.js';
import { MfaService } from './mfa.service.js';
import { hashPassword, hashToken, newToken, verifyPassword } from './password.js';

export const SESSION_COOKIE = 'sid';
const CHALLENGE_MINUTES = 5;
const CHALLENGE_ATTEMPTS = 5;

export function readSessionCookie(request: Request): string | undefined {
  for (const part of (request.headers.cookie ?? '').split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === SESSION_COOKIE) return value.join('=') || undefined;
  }
  return undefined;
}

async function membershipsOf(tx: Tx, userId: string): Promise<ActiveMembership[]> {
  const rows = await tx.membership.findMany({
    where: { userId, school: { status: 'ACTIVE' } },
    include: { school: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  return rows.map((row) => ({ id: row.id, schoolId: row.schoolId, schoolName: row.school.name, role: row.role }));
}

@Injectable()
export class AuthService {
  constructor(
    private readonly db: Db,
    private readonly mfa: MfaService,
  ) {}

  async login(emailAddress: string, password: string, meta: { requestId?: string; ip?: string }) {
    const user = await this.db.global.user.findUnique({ where: { email: emailAddress } });
    const valid = await verifyPassword(password, user?.passwordHash);
    if (!user || !valid || user.status !== 'ACTIVE') {
      await this.db.run({}, (tx) =>
        audit(tx, { ...meta, actorUserId: user?.id, action: 'auth.login', result: 'failure' }),
      );
      throw new UnauthorizedException('Email atau kata sandi salah.');
    }
    return this.db.run({ userId: user.id }, async (tx) => {
      const second = await tx.mfaCredential.findUnique({ where: { userId: user.id }, select: { confirmedAt: true } });
      if (second?.confirmedAt) {
        // The password alone opens nothing: a short-lived challenge waits for the code from the authenticator app.
        const challenge = newToken();
        const expiresAt = new Date(Date.now() + CHALLENGE_MINUTES * 60_000);
        await tx.loginChallenge.deleteMany({ where: { userId: user.id } });
        await tx.loginChallenge.create({ data: { userId: user.id, tokenHash: hashToken(challenge), expiresAt } });
        await audit(tx, { ...meta, actorUserId: user.id, action: 'auth.login_password_ok' });
        return { mfaRequired: true as const, challenge, expiresAt };
      }
      const memberships = await membershipsOf(tx, user.id);
      const session = await this.createSession(tx, user.id, memberships.length === 1 ? memberships[0].id : null);
      await audit(tx, { ...meta, actorUserId: user.id, action: 'auth.login' });
      return { mfaRequired: false as const, ...session };
    });
  }

  /** The second step of signing in. Each try counts before it is checked, so parallel guesses cannot beat the limit. */
  async completeMfaLogin(challenge: string, code: string, meta: { requestId?: string; ip?: string }) {
    const invalid = () => new UnauthorizedException('Kode salah atau sudah kedaluwarsa. Masuk ulang dengan kata sandi.');
    // Answered after the transaction: throwing inside it would roll back the attempt count and the audit entry.
    const session = await this.db.run({}, async (tx) => {
      const counted = await tx.loginChallenge.updateManyAndReturn({
        where: { tokenHash: hashToken(challenge), expiresAt: { gt: new Date() }, attempts: { lt: CHALLENGE_ATTEMPTS } },
        data: { attempts: { increment: 1 } },
        select: { id: true, userId: true },
      });
      if (counted.length !== 1) return null;
      const { id, userId } = counted[0];
      const user = await tx.user.findUnique({ where: { id: userId }, select: { status: true } });
      const valid = user?.status === 'ACTIVE' && (await this.mfa.verifyCode(tx, userId, code));
      if (!valid) {
        await audit(tx, { ...meta, actorUserId: userId, action: 'auth.login', result: 'failure' });
        return null;
      }
      await tx.loginChallenge.delete({ where: { id } });
      const memberships = await membershipsOf(tx, userId);
      const created = await this.createSession(tx, userId, memberships.length === 1 ? memberships[0].id : null);
      await audit(tx, { ...meta, actorUserId: userId, action: 'auth.login' });
      return created;
    });
    if (!session) throw invalid();
    return session;
  }

  private async createSession(tx: Tx, userId: string, activeMembershipId: string | null) {
    const token = newToken();
    const expiresAt = new Date(Date.now() + loadConfig().sessionTtlMs);
    await tx.session.create({ data: { userId, activeMembershipId, tokenHash: hashToken(token), expiresAt } });
    return { token, expiresAt };
  }

  /** Reads user, status and role on every request so revocation and role changes apply immediately. */
  async resolve(token: string | undefined): Promise<AuthContext | null> {
    if (!token) return null;
    const session = await this.db.global.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });
    if (!session || session.revokedAt || session.expiresAt <= new Date() || session.user.status !== 'ACTIVE') {
      return null;
    }
    const memberships = await this.db.run({ userId: session.userId }, (tx) => membershipsOf(tx, session.userId));
    const membership = memberships.find((m) => m.id === session.activeMembershipId) ?? null;
    // Only administrators are asked for a second step, so everyone else costs no extra query.
    let mfaSetupRequired = false;
    if (loadConfig().mfaEnforced && (session.user.isPlatformAdmin || membership?.role === 'SCHOOL_ADMIN')) {
      const second = await this.db.global.mfaCredential.findUnique({ where: { userId: session.userId }, select: { confirmedAt: true } });
      mfaSetupRequired = !second?.confirmedAt;
    }
    return {
      sessionId: session.id,
      userId: session.userId,
      email: session.user.email,
      fullName: session.user.fullName,
      isPlatformAdmin: session.user.isPlatformAdmin,
      membership,
      mfaSetupRequired,
    };
  }

  /** Keeps the current session and ends every other one of the same account. */
  async changePassword(auth: AuthContext, current: string, next: string) {
    const user = await this.db.global.user.findUniqueOrThrow({ where: { id: auth.userId } });
    if (!(await verifyPassword(current, user.passwordHash))) throw new BadRequestException('Kata sandi saat ini salah.');
    if (current === next) throw new BadRequestException('Kata sandi baru harus berbeda.');
    const passwordHash = await hashPassword(next);
    await this.db.run({ schoolId: auth.membership?.schoolId, userId: auth.userId }, async (tx) => {
      await tx.user.update({ where: { id: auth.userId }, data: { passwordHash } });
      await tx.session.updateMany({ where: { userId: auth.userId, id: { not: auth.sessionId }, revokedAt: null }, data: { revokedAt: new Date() } });
      await audit(tx, { ...actor(auth), action: 'auth.change_password' });
    });
    return { changed: true };
  }

  memberships(auth: AuthContext) {
    return this.db.run({ userId: auth.userId }, (tx) => membershipsOf(tx, auth.userId));
  }

  async switchMembership(auth: AuthContext, membershipId: string) {
    return this.db.run({ userId: auth.userId }, async (tx) => {
      const target = (await membershipsOf(tx, auth.userId)).find((m) => m.id === membershipId);
      if (!target) throw new NotFoundException('Keanggotaan sekolah tidak ditemukan.');
      await tx.session.update({ where: { id: auth.sessionId }, data: { activeMembershipId: target.id } });
      await setScope(tx, { schoolId: target.schoolId, userId: auth.userId });
      await audit(tx, { ...actor(auth), schoolId: target.schoolId, action: 'auth.switch_school' });
      return target;
    });
  }

  async refresh(auth: AuthContext) {
    return this.db.run({ userId: auth.userId }, async (tx) => {
      const revoked = await tx.session.updateMany({
        where: { id: auth.sessionId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (revoked.count !== 1) throw new UnauthorizedException('Sesi sudah berakhir.');
      return this.createSession(tx, auth.userId, auth.membership?.id ?? null);
    });
  }

  async logout(auth: AuthContext) {
    await this.db.run({ schoolId: auth.membership?.schoolId, userId: auth.userId }, async (tx) => {
      await tx.session.update({ where: { id: auth.sessionId }, data: { revokedAt: new Date() } });
      await audit(tx, { ...actor(auth), action: 'auth.logout' });
    });
  }
}
