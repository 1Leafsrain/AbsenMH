-- CreateEnum
CREATE TYPE "DeviceKind" AS ENUM ('RFID_READER', 'FACE_TERMINAL');

-- CreateEnum
CREATE TYPE "CredentialKind" AS ENUM ('RFID_CARD', 'FACE_REF');

-- CreateEnum
CREATE TYPE "CredentialStatus" AS ENUM ('ACTIVE', 'BLOCKED');

-- CreateEnum
CREATE TYPE "AttendanceSource" AS ENUM ('MANUAL', 'RFID', 'FACE');

-- CreateEnum
CREATE TYPE "TapResult" AS ENUM ('ACCEPTED', 'DUPLICATE', 'UNKNOWN_CREDENTIAL', 'BLOCKED_CREDENTIAL', 'NO_CONSENT');

-- CreateEnum
CREATE TYPE "TapDirection" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "ViolationSeverity" AS ENUM ('LIGHT', 'MEDIUM', 'HEAVY');

-- CreateEnum
CREATE TYPE "ViolationStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');

-- AlterTable
ALTER TABLE "school_settings" ADD COLUMN     "attendance_start" TEXT,
ADD COLUMN     "late_after_minutes" INTEGER NOT NULL DEFAULT 15;

-- AlterTable
ALTER TABLE "attendance_marks" ADD COLUMN     "arrived_at" TIMESTAMP(3),
ADD COLUMN     "device_id" UUID,
ADD COLUMN     "source" "AttendanceSource" NOT NULL DEFAULT 'MANUAL';

-- CreateTable
CREATE TABLE "mfa_credentials" (
    "user_id" UUID NOT NULL,
    "secret_cipher" TEXT NOT NULL,
    "confirmed_at" TIMESTAMP(3),
    "last_used_step" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mfa_credentials_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "mfa_recovery_codes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "code_hash" TEXT NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mfa_recovery_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "login_challenges" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_resets" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_by_user_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_resets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_devices" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "DeviceKind" NOT NULL,
    "location" TEXT,
    "simulated" BOOLEAN NOT NULL DEFAULT true,
    "token_hash" TEXT NOT NULL,
    "last_seen_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "access_credentials" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "kind" "CredentialKind" NOT NULL,
    "identifier" TEXT NOT NULL,
    "student_id" UUID,
    "teacher_id" UUID,
    "status" "CredentialStatus" NOT NULL DEFAULT 'ACTIVE',
    "consent_recorded_at" TIMESTAMP(3),
    "consent_note" TEXT,
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "access_credentials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "access_events" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "event_key" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "credential_id" UUID,
    "student_id" UUID,
    "teacher_id" UUID,
    "direction" "TapDirection" NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "result" "TapResult" NOT NULL,
    "effect" TEXT,
    "simulated" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "access_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teacher_attendance" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "status" "AttendanceStatus" NOT NULL,
    "check_in_at" TIMESTAMP(3),
    "check_out_at" TIMESTAMP(3),
    "note" TEXT,
    "source" "AttendanceSource" NOT NULL DEFAULT 'MANUAL',
    "device_id" UUID,
    "recorded_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "teacher_attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "violations" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "severity" "ViolationSeverity" NOT NULL,
    "points" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "status" "ViolationStatus" NOT NULL DEFAULT 'OPEN',
    "reported_by_user_id" UUID NOT NULL,
    "closed_by_user_id" UUID,
    "closed_at" TIMESTAMP(3),
    "close_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "violations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mfa_recovery_codes_code_hash_key" ON "mfa_recovery_codes"("code_hash");

-- CreateIndex
CREATE INDEX "mfa_recovery_codes_user_id_idx" ON "mfa_recovery_codes"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "login_challenges_token_hash_key" ON "login_challenges"("token_hash");

-- CreateIndex
CREATE INDEX "login_challenges_user_id_idx" ON "login_challenges"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "password_resets_token_hash_key" ON "password_resets"("token_hash");

-- CreateIndex
CREATE INDEX "password_resets_user_id_idx" ON "password_resets"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_devices_token_hash_key" ON "attendance_devices"("token_hash");

-- CreateIndex
CREATE INDEX "attendance_devices_school_id_created_at_idx" ON "attendance_devices"("school_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_devices_school_id_id_key" ON "attendance_devices"("school_id", "id");

-- CreateIndex
CREATE INDEX "access_credentials_school_id_student_id_idx" ON "access_credentials"("school_id", "student_id");

-- CreateIndex
CREATE INDEX "access_credentials_school_id_teacher_id_idx" ON "access_credentials"("school_id", "teacher_id");

-- CreateIndex
CREATE UNIQUE INDEX "access_credentials_school_id_id_key" ON "access_credentials"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "access_credentials_school_id_kind_identifier_key" ON "access_credentials"("school_id", "kind", "identifier");

-- CreateIndex
CREATE INDEX "access_events_school_id_occurred_at_idx" ON "access_events"("school_id", "occurred_at");

-- CreateIndex
CREATE INDEX "access_events_school_id_identifier_occurred_at_idx" ON "access_events"("school_id", "identifier", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "access_events_school_id_device_id_event_key_key" ON "access_events"("school_id", "device_id", "event_key");

-- CreateIndex
CREATE INDEX "teacher_attendance_school_id_date_idx" ON "teacher_attendance"("school_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "teacher_attendance_school_id_id_key" ON "teacher_attendance"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "teacher_attendance_school_id_teacher_id_date_key" ON "teacher_attendance"("school_id", "teacher_id", "date");

-- CreateIndex
CREATE INDEX "violations_school_id_student_id_date_idx" ON "violations"("school_id", "student_id", "date");

-- CreateIndex
CREATE INDEX "violations_school_id_status_created_at_idx" ON "violations"("school_id", "status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "violations_school_id_id_key" ON "violations"("school_id", "id");

-- AddForeignKey
ALTER TABLE "attendance_marks" ADD CONSTRAINT "attendance_marks_school_id_device_id_fkey" FOREIGN KEY ("school_id", "device_id") REFERENCES "attendance_devices"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mfa_credentials" ADD CONSTRAINT "mfa_credentials_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mfa_recovery_codes" ADD CONSTRAINT "mfa_recovery_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "login_challenges" ADD CONSTRAINT "login_challenges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_devices" ADD CONSTRAINT "attendance_devices_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_credentials" ADD CONSTRAINT "access_credentials_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_credentials" ADD CONSTRAINT "access_credentials_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_credentials" ADD CONSTRAINT "access_credentials_school_id_teacher_id_fkey" FOREIGN KEY ("school_id", "teacher_id") REFERENCES "teachers"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_events" ADD CONSTRAINT "access_events_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_events" ADD CONSTRAINT "access_events_school_id_device_id_fkey" FOREIGN KEY ("school_id", "device_id") REFERENCES "attendance_devices"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_events" ADD CONSTRAINT "access_events_school_id_credential_id_fkey" FOREIGN KEY ("school_id", "credential_id") REFERENCES "access_credentials"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_events" ADD CONSTRAINT "access_events_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_events" ADD CONSTRAINT "access_events_school_id_teacher_id_fkey" FOREIGN KEY ("school_id", "teacher_id") REFERENCES "teachers"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_attendance" ADD CONSTRAINT "teacher_attendance_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_attendance" ADD CONSTRAINT "teacher_attendance_school_id_teacher_id_fkey" FOREIGN KEY ("school_id", "teacher_id") REFERENCES "teachers"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_attendance" ADD CONSTRAINT "teacher_attendance_school_id_device_id_fkey" FOREIGN KEY ("school_id", "device_id") REFERENCES "attendance_devices"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "violations" ADD CONSTRAINT "violations_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "violations" ADD CONSTRAINT "violations_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Integrity rules Prisma cannot express ---------------------------------------------------------------
-- A credential belongs to exactly one person; the identifier looks like what it claims to be.
ALTER TABLE access_credentials ADD CONSTRAINT access_credentials_one_holder
  CHECK ((student_id IS NOT NULL)::int + (teacher_id IS NOT NULL)::int = 1);
ALTER TABLE access_credentials ADD CONSTRAINT access_credentials_identifier_shape
  CHECK ((kind = 'RFID_CARD' AND identifier ~ '^[0-9A-F]{4,20}$') OR (kind = 'FACE_REF' AND identifier ~ '^[A-Za-z0-9_-]{4,64}$'));
ALTER TABLE access_events ADD CONSTRAINT access_events_key_length CHECK (char_length(event_key) BETWEEN 4 AND 64);
ALTER TABLE teacher_attendance ADD CONSTRAINT teacher_attendance_times CHECK (check_out_at IS NULL OR check_in_at IS NULL OR check_out_at >= check_in_at);
ALTER TABLE violations ADD CONSTRAINT violations_points CHECK (points BETWEEN 1 AND 100);
ALTER TABLE school_settings ADD CONSTRAINT school_settings_late_minutes CHECK (late_after_minutes BETWEEN 0 AND 240);
ALTER TABLE school_settings ADD CONSTRAINT school_settings_start_shape CHECK (attendance_start IS NULL OR attendance_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
ALTER TABLE login_challenges ADD CONSTRAINT login_challenges_attempts CHECK (attempts >= 0);

-- Tenant isolation ---------------------------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['attendance_devices', 'access_credentials', 'access_events', 'teacher_attendance', 'violations'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (school_id = (SELECT NULLIF(current_setting(''app.school_id'', true), '''')::uuid))
         WITH CHECK (school_id = (SELECT NULLIF(current_setting(''app.school_id'', true), '''')::uuid))', t);
  END LOOP;
END $$;

-- Runtime privileges. Taps and violations are never deleted; the log of taps is also never changed.
GRANT SELECT, INSERT, UPDATE ON attendance_devices, access_credentials, teacher_attendance, violations TO school_app;
GRANT SELECT, INSERT ON access_events TO school_app;
-- Account security tables are global like users and sessions; they are reached only through the API.
GRANT SELECT, INSERT, UPDATE, DELETE ON mfa_credentials, mfa_recovery_codes TO school_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON login_challenges TO school_app;
GRANT SELECT, INSERT, UPDATE ON password_resets TO school_app;
