import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { audit } from '../audit/audit.js';
import { loadConfig } from '../config.js';
import { Db, type Tx } from '../database/db.js';
import { actor, type AuthContext } from './context.js';
import {
  checkTotp,
  hashRecovery,
  looksLikeRecovery,
  newRecoveryCode,
  newSecret,
  open,
  otpauthUri,
  base32,
  RECOVERY_CODES,
  seal,
} from './mfa.js';
import { verifyPassword } from './password.js';

const wrongProof = () => new BadRequestException('Kata sandi atau kode salah.');

/** Authenticator-app enrolment and checks. Administrators must have it when `MFA_ENFORCE` is on (default in production). */
@Injectable()
export class MfaService {
  constructor(private readonly db: Db) {}

  /** True for platform operators and for anyone who administers a school. */
  private async enforcedFor(tx: Tx, auth: AuthContext) {
    if (!loadConfig().mfaEnforced) return false;
    if (auth.isPlatformAdmin) return true;
    return (await tx.membership.count({ where: { userId: auth.userId, role: 'SCHOOL_ADMIN' } })) > 0;
  }

  status(auth: AuthContext) {
    return this.db.run({ userId: auth.userId }, async (tx) => {
      const credential = await tx.mfaCredential.findUnique({ where: { userId: auth.userId }, select: { confirmedAt: true } });
      const left = await tx.mfaRecoveryCode.count({ where: { userId: auth.userId, usedAt: null } });
      return {
        enabled: !!credential?.confirmedAt,
        setupStarted: !!credential && !credential.confirmedAt,
        required: await this.enforcedFor(tx, auth),
        recoveryCodesLeft: credential?.confirmedAt ? left : 0,
      };
    });
  }

  /** Makes a new secret. Nothing protects the account until `enable` confirms a code from the app. */
  begin(auth: AuthContext) {
    return this.db.run({ userId: auth.userId }, async (tx) => {
      const existing = await tx.mfaCredential.findUnique({ where: { userId: auth.userId }, select: { confirmedAt: true } });
      if (existing?.confirmedAt) throw new ConflictException('Verifikasi dua langkah sudah aktif.');
      const secret = newSecret();
      const secretCipher = seal(secret, auth.userId);
      await tx.mfaCredential.upsert({
        where: { userId: auth.userId },
        create: { userId: auth.userId, secretCipher },
        update: { secretCipher, lastUsedStep: null },
      });
      return { secret: base32(secret), uri: otpauthUri(auth.email, secret) };
    });
  }

  enable(auth: AuthContext, code: string) {
    return this.db.run({ userId: auth.userId, schoolId: auth.membership?.schoolId }, async (tx) => {
      const credential = await tx.mfaCredential.findUnique({ where: { userId: auth.userId } });
      if (!credential) throw new BadRequestException('Mulai pengaturan verifikasi dua langkah terlebih dahulu.');
      if (credential.confirmedAt) throw new ConflictException('Verifikasi dua langkah sudah aktif.');
      const step = checkTotp(open(credential.secretCipher, auth.userId), code.replace(/\s/g, ''), null);
      if (step === null) throw new BadRequestException('Kode tidak cocok. Periksa jam ponsel Anda lalu coba lagi.');
      await tx.mfaCredential.update({ where: { userId: auth.userId }, data: { confirmedAt: new Date(), lastUsedStep: step } });
      const recoveryCodes = await this.replaceRecoveryCodes(tx, auth.userId);
      await audit(tx, { ...actor(auth), action: 'auth.mfa_enabled' });
      return { recoveryCodes };
    });
  }

  async disable(auth: AuthContext, password: string, code: string) {
    const done = await this.db.run({ userId: auth.userId, schoolId: auth.membership?.schoolId }, async (tx) => {
      if (await this.enforcedFor(tx, auth)) throw new ForbiddenException('Administrator wajib memakai verifikasi dua langkah.');
      if (!(await this.confirmOwner(tx, auth, password, code))) return null;
      await tx.mfaCredential.delete({ where: { userId: auth.userId } });
      await tx.mfaRecoveryCode.deleteMany({ where: { userId: auth.userId } });
      await audit(tx, { ...actor(auth), action: 'auth.mfa_disabled' });
      return { enabled: false };
    });
    if (!done) throw wrongProof();
    return done;
  }

  async regenerate(auth: AuthContext, password: string, code: string) {
    const done = await this.db.run({ userId: auth.userId, schoolId: auth.membership?.schoolId }, async (tx) => {
      if (!(await this.confirmOwner(tx, auth, password, code))) return null;
      const recoveryCodes = await this.replaceRecoveryCodes(tx, auth.userId);
      await audit(tx, { ...actor(auth), action: 'auth.mfa_recovery_regenerated' });
      return { recoveryCodes };
    });
    if (!done) throw wrongProof();
    return done;
  }

  /** A correct password and a current code (or an unused recovery code) from the account's owner. */
  private async confirmOwner(tx: Tx, auth: AuthContext, password: string, code: string): Promise<boolean> {
    const user = await tx.user.findUniqueOrThrow({ where: { id: auth.userId }, select: { passwordHash: true } });
    const passwordOk = await verifyPassword(password, user.passwordHash);
    const codeOk = await this.verifyCode(tx, auth.userId, code);
    if (passwordOk && codeOk) return true;
    await audit(tx, { ...actor(auth), action: 'auth.mfa_confirm', result: 'failure' });
    return false;
  }

  private async replaceRecoveryCodes(tx: Tx, userId: string) {
    const codes = Array.from({ length: RECOVERY_CODES }, newRecoveryCode);
    await tx.mfaRecoveryCode.deleteMany({ where: { userId } });
    await tx.mfaRecoveryCode.createMany({ data: codes.map((code) => ({ userId, codeHash: hashRecovery(code) })) });
    return codes;
  }

  /** Accepts a current app code once, or an unused recovery code once. */
  async verifyCode(tx: Tx, userId: string, input: string): Promise<boolean> {
    const credential = await tx.mfaCredential.findUnique({ where: { userId } });
    if (!credential?.confirmedAt) return false;
    const code = input.replace(/\s/g, '');
    if (/^\d{6}$/.test(code)) {
      const step = checkTotp(open(credential.secretCipher, userId), code, credential.lastUsedStep);
      if (step === null) return false;
      // The condition makes the "used once" rule hold even for two requests at the same moment.
      const moved = await tx.mfaCredential.updateMany({
        where: { userId, OR: [{ lastUsedStep: null }, { lastUsedStep: { lt: step } }] },
        data: { lastUsedStep: step },
      });
      return moved.count === 1;
    }
    if (!looksLikeRecovery(code)) return false;
    const used = await tx.mfaRecoveryCode.updateMany({ where: { userId, codeHash: hashRecovery(code), usedAt: null }, data: { usedAt: new Date() } });
    return used.count === 1;
  }

  /** Removes the second step, e.g. for a lost phone. The caller records who did it. */
  async clear(tx: Tx, userId: string) {
    await tx.mfaCredential.deleteMany({ where: { userId } });
    await tx.mfaRecoveryCode.deleteMany({ where: { userId } });
    await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
}
