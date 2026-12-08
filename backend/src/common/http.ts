import {
  ArgumentsHost,
  Catch,
  type CallHandler,
  type ExceptionFilter,
  type ExecutionContext,
  HttpException,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { map } from 'rxjs';
import { Prisma } from '../generated/prisma/client.js';

export type ApiRequest = Request & { requestId?: string };

export class Page<T> {
  constructor(
    readonly items: T[],
    readonly nextCursor: string | null,
  ) {}
}

/** Success envelope from the SRS: { success, data, meta? } */
@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(
      map((value: unknown) =>
        value instanceof Page
          ? { success: true, data: value.items, meta: { nextCursor: value.nextCursor } }
          : { success: true, data: value ?? null },
      ),
    );
  }
}

const CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  429: 'TOO_MANY_REQUESTS',
};

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(error: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest<ApiRequest>();
    const response = http.getResponse<Response>();
    let status = 500;
    let message = 'Terjadi kesalahan pada server.';
    let details: unknown;

    if (error instanceof HttpException) {
      status = error.getStatus();
      const body = error.getResponse();
      const raw = typeof body === 'string' ? body : (body as { message?: unknown }).message;
      if (Array.isArray(raw)) {
        message = 'Data yang dikirim tidak valid.';
        details = raw;
      } else if (typeof raw === 'string') {
        message = raw;
      }
    } else if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      status = 409;
      message = 'Data dengan nilai tersebut sudah ada.';
    } else if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      status = 400;
      message = 'Referensi data tidak ditemukan.';
    } else if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      status = 404;
      message = 'Data tidak ditemukan.';
    } else {
      // Log the error type and stack, never request bodies.
      this.logger.error(`${request.requestId}: ${error instanceof Error ? error.stack : 'unknown error'}`);
    }

    response.status(status).json({
      success: false,
      error: { code: CODES[status] ?? 'INTERNAL_ERROR', message, details, requestId: request.requestId },
    });
  }
}

export function requestId(request: ApiRequest, response: Response, next: NextFunction) {
  request.requestId = randomUUID();
  response.setHeader('X-Request-Id', request.requestId);
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Cache-Control', 'no-store');
  next();
}

/** The routes a reader or gate screen calls with its device token: taps, and checking in. */
export const DEVICE_PATHS = new Set(['/v1/devices/events', '/v1/devices/heartbeat']);

/** CSRF defence for cookie sessions: state-changing requests must come from the web origin. */
export function requireTrustedOrigin(allowed: string[]) {
  return (request: ApiRequest, response: Response, next: NextFunction) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next();
    if (request.headers.origin && allowed.includes(request.headers.origin)) return next();
    // Card readers are not browsers and send no Origin. Those routes never read the session cookie, so a forged
    // cross-site request has nothing to ride on; it needs the device's own token.
    if (DEVICE_PATHS.has(request.path) && typeof request.headers['x-device-token'] === 'string') return next();
    response.status(403).json({
      success: false,
      error: { code: 'FORBIDDEN', message: 'Origin permintaan tidak diizinkan.', requestId: request.requestId },
    });
  };
}
