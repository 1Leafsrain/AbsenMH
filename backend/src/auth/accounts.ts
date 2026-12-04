import { ConflictException } from '@nestjs/common';
import type { Tx } from '../database/db.js';
import type { Role } from '../generated/prisma/client.js';
import { hashPassword } from './password.js';

/**
 * Creates a sign-in account with a membership in the school of the current transaction scope.
 * An existing email is rejected: linking another school's account needs an invitation flow (not built yet).
 */
export async function createAccount(
  tx: Tx,
  schoolId: string,
  role: Role,
  input: { email: string; password: string; fullName: string },
): Promise<string> {
  if (await tx.user.findUnique({ where: { email: input.email }, select: { id: true } })) {
    throw new ConflictException('Email sudah dipakai akun lain.');
  }
  const user = await tx.user.create({
    data: { email: input.email, fullName: input.fullName, passwordHash: await hashPassword(input.password) },
  });
  await tx.membership.create({ data: { schoolId, userId: user.id, role } });
  return user.id;
}
