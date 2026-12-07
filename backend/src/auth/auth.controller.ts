import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { z } from 'zod';
import { email, id, newPassword } from '../common/schemas.js';
import { loadConfig } from '../config.js';
import { AuthService, SESSION_COOKIE } from './auth.service.js';
import { Auth, Authenticated, type AuthContext, type AuthRequest, MfaExempt, Public } from './context.js';
import { MfaService } from './mfa.service.js';
import { RecoveryService } from './recovery.service.js';

const loginSchema = z.strictObject({ email, password: z.string().min(1).max(200) });
const switchSchema = z.strictObject({ membershipId: id });
const passwordSchema = z.strictObject({ currentPassword: z.string().min(1).max(200), newPassword });
const codeSchema = z.strictObject({ code: z.string().trim().min(6).max(20) });
const challengeSchema = z.strictObject({ challenge: z.string().min(20).max(100), code: z.string().trim().min(6).max(20) });
const proofSchema = z.strictObject({ password: z.string().min(1).max(200), code: z.string().trim().min(6).max(20) });
const forgotSchema = z.strictObject({ email });
const resetSchema = z.strictObject({ token: z.string().min(20).max(100), newPassword });

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: loadConfig().production,
  path: '/',
});

function profile(auth: AuthContext) {
  const { userId, email: address, fullName, isPlatformAdmin, membership, mfaSetupRequired } = auth;
  return { userId, email: address, fullName, isPlatformAdmin, membership, mfaSetupRequired: !!mfaSetupRequired };
}

/** Counted per address. A few tries a minute is plenty for a person and little for a guesser. */
const slow = (limit: number) => ({ default: { ttl: 60_000, limit } });

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly mfa: MfaService,
    private readonly recovery: RecoveryService,
  ) {}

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
    const result = await this.auth.login(body.email, body.password, { requestId: request.requestId, ip: request.ip });
    // With a second step enabled no session exists yet; the browser must send the code with the challenge.
    if (result.mfaRequired) return { mfaRequired: true, challenge: result.challenge, expiresAt: result.expiresAt };
    response.cookie(SESSION_COOKIE, result.token, { ...cookieOptions(), expires: result.expiresAt });
    return { mfaRequired: false, expiresAt: result.expiresAt };
  }

  @Public()
  @Post('mfa/verify')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: () => loadConfig().loginLimitPerMinute * 2 } })
  async verify(
    @Body({ schema: challengeSchema }) body: z.infer<typeof challengeSchema>,
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const session = await this.auth.completeMfaLogin(body.challenge, body.code, { requestId: request.requestId, ip: request.ip });
    response.cookie(SESSION_COOKIE, session.token, { ...cookieOptions(), expires: session.expiresAt });
    return { expiresAt: session.expiresAt };
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(200)
  @Throttle(slow(5))
  forgotPassword(@Body({ schema: forgotSchema }) body: z.infer<typeof forgotSchema>, @Req() request: AuthRequest) {
    return this.recovery.request(body.email, { requestId: request.requestId, ip: request.ip });
  }

  @Public()
  @Post('reset-password')
  @HttpCode(200)
  @Throttle(slow(10))
  resetPassword(@Body({ schema: resetSchema }) body: z.infer<typeof resetSchema>, @Req() request: AuthRequest) {
    return this.recovery.reset(body.token, body.newPassword, { requestId: request.requestId, ip: request.ip });
  }

  @Authenticated()
  @MfaExempt()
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
  @MfaExempt()
  @Post('change-password')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 5, getTracker: (request: Record<string, any>) => String(request.headers.cookie) } })
  changePassword(@Auth() auth: AuthContext, @Body({ schema: passwordSchema }) body: z.infer<typeof passwordSchema>) {
    return this.auth.changePassword(auth, body.currentPassword, body.newPassword);
  }

  @Authenticated()
  @MfaExempt()
  @Get('me')
  me(@Auth() auth: AuthContext) {
    return profile(auth);
  }

  @Authenticated()
  @MfaExempt()
  @Get('memberships')
  memberships(@Auth() auth: AuthContext) {
    return this.auth.memberships(auth);
  }

  @Authenticated()
  @MfaExempt()
  @Post('switch-school')
  @HttpCode(200)
  switchSchool(@Auth() auth: AuthContext, @Body({ schema: switchSchema }) body: z.infer<typeof switchSchema>) {
    return this.auth.switchMembership(auth, body.membershipId);
  }

  // -- Second step (authenticator app) ---------------------------------------------------------------

  @Authenticated()
  @MfaExempt()
  @Get('mfa')
  mfaStatus(@Auth() auth: AuthContext) {
    return this.mfa.status(auth);
  }

  @Authenticated()
  @MfaExempt()
  @Post('mfa/setup')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10, getTracker: (request: Record<string, any>) => String(request.headers.cookie) } })
  mfaSetup(@Auth() auth: AuthContext) {
    return this.mfa.begin(auth);
  }

  @Authenticated()
  @MfaExempt()
  @Post('mfa/enable')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10, getTracker: (request: Record<string, any>) => String(request.headers.cookie) } })
  mfaEnable(@Auth() auth: AuthContext, @Body({ schema: codeSchema }) body: z.infer<typeof codeSchema>) {
    return this.mfa.enable(auth, body.code);
  }

  @Authenticated()
  @MfaExempt()
  @Post('mfa/disable')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 5, getTracker: (request: Record<string, any>) => String(request.headers.cookie) } })
  mfaDisable(@Auth() auth: AuthContext, @Body({ schema: proofSchema }) body: z.infer<typeof proofSchema>) {
    return this.mfa.disable(auth, body.password, body.code);
  }

  @Authenticated()
  @MfaExempt()
  @Post('mfa/recovery-codes')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 5, getTracker: (request: Record<string, any>) => String(request.headers.cookie) } })
  mfaRecoveryCodes(@Auth() auth: AuthContext, @Body({ schema: proofSchema }) body: z.infer<typeof proofSchema>) {
    return this.mfa.regenerate(auth, body.password, body.code);
  }
}
