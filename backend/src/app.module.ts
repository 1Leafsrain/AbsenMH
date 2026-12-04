import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AcademicsController } from './academics/academics.controller.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthService } from './auth/auth.service.js';
import { EnvelopeInterceptor, ErrorFilter } from './common/http.js';
import { DatabaseModule } from './database/db.js';
import { HealthController } from './health.controller.js';
import { PlatformController } from './platform/platform.controller.js';
import { SchoolController } from './school/school.controller.js';
import { FamilyController, StudentsController } from './students/students.controller.js';
import { StudentsService } from './students/students.service.js';

@Module({
  imports: [DatabaseModule, ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 600 }] })],
  controllers: [
    HealthController,
    AuthController,
    PlatformController,
    SchoolController,
    StudentsController,
    FamilyController,
    AcademicsController,
  ],
  providers: [
    AuthService,
    StudentsService,
    // Order matters: rate limit first, then authentication and authorization.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_PIPE, useFactory: () => new StandardSchemaValidationPipe() },
    { provide: APP_INTERCEPTOR, useClass: EnvelopeInterceptor },
    { provide: APP_FILTER, useClass: ErrorFilter },
  ],
})
export class AppModule {}
