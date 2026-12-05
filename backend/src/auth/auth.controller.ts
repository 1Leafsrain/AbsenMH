import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { z } from 'zod';
import { email, id, newPassword } from '../common/schemas.js';
import { loadConfig } from '../config.js';
import { AuthService, SESSION_COOKIE } from './auth.service.js';
import { Auth, Authenticated, type AuthContext, type AuthRequest, Public } from './context.js';

const loginSchema = z.strictObject({ email, password: z.string().min(1).max(200) });
const switchSchema = z.strictObject({ membershipId: id });
const passwordSchema = z.strictObject({ currentPassword: z.string().min(1).max(200), newPassword });

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: loadConfig().production,
  path: '/',
});

function profile(auth: AuthContext) {
  const { userId, email: address, fullName, isPlatformAdmin, membership } = auth;
  return { userId, email: address, fullName, isPlatformAdmin, membership };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle({
    default: {
      ttl: 60_000,
      limit: () => loadConfig().loginLimitPerMinute,
      getTracker: (request: Record<string, any>) => `${request.ip}:${String(request.body?.email).toLowerCase()}`,
    },
  })
  async login(
    @Body({ schema: loginSchema }) body: z.infer<typeof loginSchema>,
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const session = await this.auth.login(body.email, body.password, { requestId: request.requestId, ip: request.ip });
    response.cookie(SESSION_COOKIE, session.token, { ...cookieOptions(), expires: session.expiresAt });
    return { expiresAt: session.expiresAt };
  }

  @Authenticated()
  @Post('logout')
  @HttpCode(200)
  async logout(@Auth() auth: AuthContext, @Res({ passthrough: true }) response: Response) {
    await this.auth.logout(auth);
    response.clearCookie(SESSION_COOKIE, cookieOptions());
    return null;
  }

  @Authenticated()
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Auth() auth: AuthContext, @Res({ passthrough: true }) response: Response) {
    const session = await this.auth.refresh(auth);
    response.cookie(SESSION_COOKIE, session.token, { ...cookieOptions(), expires: session.expiresAt });
    return { expiresAt: session.expiresAt };
  }

  @Authenticated()
  @Post('change-password')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 5, getTracker: (request: Record<string, any>) => String(request.headers.cookie) } })
  changePassword(@Auth() auth: AuthContext, @Body({ schema: passwordSchema }) body: z.infer<typeof passwordSchema>) {
    return this.auth.changePassword(auth, body.currentPassword, body.newPassword);
  }

  @Authenticated()
  @Get('me')
  me(@Auth() auth: AuthContext) {
    return profile(auth);
  }

  @Authenticated()
  @Get('memberships')
  memberships(@Auth() auth: AuthContext) {
    return this.auth.memberships(auth);
  }

  @Authenticated()
  @Post('switch-school')
  @HttpCode(200)
  switchSchool(@Auth() auth: AuthContext, @Body({ schema: switchSchema }) body: z.infer<typeof switchSchema>) {
    return this.auth.switchMembership(auth, body.membershipId);
  }
}
