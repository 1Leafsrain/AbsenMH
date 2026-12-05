import { BadRequestException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { audit } from '../audit/audit.js';
import { loadConfig } from '../config.js';
import { Db, setScope, type Tx } from '../database/db.js';
import { actor, type ActiveMembership, type AuthContext } from './context.js';
import { hashPassword, hashToken, newToken, verifyPassword } from './password.js';

export const SESSION_COOKIE = 'sid';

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
  constructor(private readonly db: Db) {}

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
      const memberships = await membershipsOf(tx, user.id);
      const session = await this.createSession(tx, user.id, memberships.length === 1 ? memberships[0].id : null);
      await audit(tx, { ...meta, actorUserId: user.id, action: 'auth.login' });
      return session;
    });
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
    return {
      sessionId: session.id,
      userId: session.userId,
      email: session.user.email,
      fullName: session.user.fullName,
      isPlatformAdmin: session.user.isPlatformAdmin,
      membership: memberships.find((m) => m.id === session.activeMembershipId) ?? null,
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
