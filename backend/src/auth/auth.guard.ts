import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ACCESS, type AccessRule, type AuthRequest, MFA_EXEMPT } from './context.js';
import { AuthService, readSessionCookie } from './auth.service.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.getAllAndOverride<AccessRule | undefined>(ACCESS, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (rule === 'public') return true;

    const request = context.switchToHttp().getRequest<AuthRequest>();
    const auth = await this.authService.resolve(readSessionCookie(request));
    if (!auth) throw new UnauthorizedException('Silakan masuk terlebih dahulu.');
    request.auth = { ...auth, requestId: request.requestId, ip: request.ip };

    if (auth.mfaSetupRequired && !this.reflector.getAllAndOverride<boolean | undefined>(MFA_EXEMPT, [context.getHandler(), context.getClass()])) {
      throw new ForbiddenException('Aktifkan verifikasi dua langkah di Pengaturan Akun sebelum melanjutkan.');
    }
    if (rule === 'authenticated') return true;
    if (rule === 'platform' && auth.isPlatformAdmin) return true;
    if (Array.isArray(rule) && auth.membership && rule.includes(auth.membership.role)) return true;
    throw new ForbiddenException('Anda tidak memiliki akses.');
  }
}
