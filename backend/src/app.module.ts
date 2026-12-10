import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AcademicsController } from './academics/academics.controller.js';
import { TeachersController } from './academics/teachers.controller.js';
import { AccountsController } from './auth/accounts.controller.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthService } from './auth/auth.service.js';
import { MfaService } from './auth/mfa.service.js';
import { RecoveryService } from './auth/recovery.service.js';
import { BulletinController } from './bulletin/bulletin.controller.js';
import { BulletinService } from './bulletin/bulletin.service.js';
import { EnvelopeInterceptor, ErrorFilter } from './common/http.js';
import { DatabaseModule } from './database/db.js';
import { FilesController } from './files/files.controller.js';
import { HealthController } from './health.controller.js';
import { CredentialsController, DevicesController } from './modules/access.controller.js';
import { AttendanceController } from './modules/attendance.controller.js';
import { AdmissionController } from './modules/admission.controller.js';
import { CanteenController } from './modules/canteen.controller.js';
import { ExamsController } from './modules/exams.controller.js';
import { QuestionSetsController } from './modules/question-sets.controller.js';
import { GateController, GuardianMessagesController } from './modules/gate.controller.js';
import { LessonCheckInController } from './modules/check-in.controller.js';
import { GradesController } from './modules/grades.controller.js';
import { LeaveRequestsController } from './modules/leave-requests.controller.js';
import { LibraryController } from './modules/library.controller.js';
import { NotificationsController } from './modules/notifications.controller.js';
import { PaymentsController } from './modules/payments.controller.js';
import { ReportCardsController } from './modules/report-cards.controller.js';
import { resourceController } from './modules/resource.js';
import { resources } from './modules/resources.js';
import { SchoolLifeController } from './modules/school-life.controller.js';
import { SettingsController } from './modules/settings.controller.js';
import { SubmissionsController } from './modules/submissions.controller.js';
import { TeacherAttendanceController } from './modules/teacher-attendance.controller.js';
import { ViolationsController } from './modules/violations.controller.js';
import { PlatformController } from './platform/platform.controller.js';
import { SchoolController } from './school/school.controller.js';
import { FamilyController, StudentsController } from './students/students.controller.js';
import { StudentsService } from './students/students.service.js';

@Module({
  imports: [DatabaseModule, ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 600 }] })],
  controllers: [
    HealthController,
    AuthController,
    AccountsController,
    PlatformController,
    SchoolController,
    StudentsController,
    FamilyController,
    AcademicsController,
    TeachersController,
    BulletinController,
    ExamsController,
    QuestionSetsController,
    GradesController,
    SchoolLifeController,
    FilesController,
    ReportCardsController,
    SettingsController,
    SubmissionsController,
    LibraryController,
    AdmissionController,
    PaymentsController,
    CanteenController,
    NotificationsController,
    AttendanceController,
    LeaveRequestsController,
    DevicesController,
    CredentialsController,
    GateController,
    GuardianMessagesController,
    LessonCheckInController,
    TeacherAttendanceController,
    ViolationsController,
    ...resources.map(resourceController),
  ],
  providers: [
    AuthService,
    MfaService,
    RecoveryService,
    StudentsService,
    BulletinService,
    // Order matters: rate limit first, then authentication and authorization.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_PIPE, useFactory: () => new StandardSchemaValidationPipe() },
    { provide: APP_INTERCEPTOR, useClass: EnvelopeInterceptor },
    { provide: APP_FILTER, useClass: ErrorFilter },
  ],
})
export class AppModule {}
