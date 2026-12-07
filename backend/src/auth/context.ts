import { createParamDecorator, type ExecutionContext, ForbiddenException, SetMetadata } from '@nestjs/common';
import type { ApiRequest } from '../common/http.js';
import type { Role } from '../generated/prisma/client.js';

export interface ActiveMembership {
  id: string;
  schoolId: string;
  schoolName: string;
  role: Role;
}

export interface AuthContext {
  sessionId: string;
  userId: string;
  email: string;
  fullName: string;
  isPlatformAdmin: boolean;
  membership: ActiveMembership | null;
  /** An administrator who has not enrolled a second step yet may only reach the routes marked `MfaExempt`. */
  mfaSetupRequired?: boolean;
  requestId?: string;
  ip?: string;
}

export type AuthRequest = ApiRequest & { auth?: AuthContext };

/** Every route declares exactly who may call it. Routes without a rule are denied. */
export type AccessRule = 'public' | 'authenticated' | 'platform' | Role[];
export const ACCESS = 'access';
export const Public = () => SetMetadata(ACCESS, 'public' satisfies AccessRule);
export const Authenticated = () => SetMetadata(ACCESS, 'authenticated' satisfies AccessRule);
export const PlatformAdmin = () => SetMetadata(ACCESS, 'platform' satisfies AccessRule);
export const Roles = (...roles: Role[]) => SetMetadata(ACCESS, roles satisfies AccessRule);

/** Routes an administrator may still call before the second step is set up: sign out, set it up, pick a school. */
export const MFA_EXEMPT = 'mfa-exempt';
export const MfaExempt = () => SetMetadata(MFA_EXEMPT, true);

export const Auth = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<AuthRequest>().auth,
);

/** Tenant context always comes from the session's membership, never from the request. */
export function tenant(auth: AuthContext) {
  if (!auth.membership) throw new ForbiddenException('Pilih sekolah terlebih dahulu.');
  return { schoolId: auth.membership.schoolId, userId: auth.userId };
}

export function actor(auth: AuthContext) {
  return {
    schoolId: auth.membership?.schoolId ?? null,
    actorUserId: auth.userId,
    requestId: auth.requestId,
    ip: auth.ip,
  };
}
