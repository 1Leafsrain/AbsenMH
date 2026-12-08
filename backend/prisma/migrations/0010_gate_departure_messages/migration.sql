-- CreateEnum
CREATE TYPE "GuardianMessageKind" AS ENUM ('ARRIVAL', 'LATE', 'DEPARTURE');

-- CreateEnum
CREATE TYPE "MessageStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'SKIPPED');

-- AlterTable
ALTER TABLE "attendance_marks" ADD COLUMN     "departed_at" TIMESTAMP(3),
ADD COLUMN     "departure_device_id" UUID;

-- AlterTable
ALTER TABLE "school_settings" ADD COLUMN     "departure_start" TEXT,
ADD COLUMN     "dismissal_time" TEXT;

-- CreateTable
CREATE TABLE "guardian_messages" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "guardian_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "kind" "GuardianMessageKind" NOT NULL,
    "phone" TEXT,
    "body" TEXT NOT NULL,
    "status" "MessageStatus" NOT NULL DEFAULT 'PENDING',
    "simulated" BOOLEAN NOT NULL DEFAULT false,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMP(3),

    CONSTRAINT "guardian_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "guardian_messages_school_id_status_created_at_idx" ON "guardian_messages"("school_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "guardian_messages_school_id_date_idx" ON "guardian_messages"("school_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "guardian_messages_school_id_id_key" ON "guardian_messages"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "guardian_messages_school_id_student_id_guardian_id_date_kin_key" ON "guardian_messages"("school_id", "student_id", "guardian_id", "date", "kind");

-- AddForeignKey
ALTER TABLE "attendance_marks" ADD CONSTRAINT "attendance_marks_school_id_departure_device_id_fkey" FOREIGN KEY ("school_id", "departure_device_id") REFERENCES "attendance_devices"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guardian_messages" ADD CONSTRAINT "guardian_messages_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guardian_messages" ADD CONSTRAINT "guardian_messages_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guardian_messages" ADD CONSTRAINT "guardian_messages_school_id_guardian_id_fkey" FOREIGN KEY ("school_id", "guardian_id") REFERENCES "guardians"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Integrity rules Prisma cannot express ---------------------------------------------------------------
ALTER TABLE school_settings ADD CONSTRAINT school_settings_departure_shape
  CHECK (departure_start IS NULL OR departure_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
ALTER TABLE school_settings ADD CONSTRAINT school_settings_dismissal_shape
  CHECK (dismissal_time IS NULL OR dismissal_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
-- Going home belongs to the daily mark, and never before arriving.
ALTER TABLE attendance_marks ADD CONSTRAINT attendance_marks_departure_daily
  CHECK ((departed_at IS NULL AND departure_device_id IS NULL) OR subject_id IS NULL);
ALTER TABLE attendance_marks ADD CONSTRAINT attendance_marks_departure_after_arrival
  CHECK (departed_at IS NULL OR arrived_at IS NULL OR departed_at >= arrived_at);
ALTER TABLE guardian_messages ADD CONSTRAINT guardian_messages_phone_shape CHECK (phone IS NULL OR phone ~ '^[0-9]{9,15}$');
ALTER TABLE guardian_messages ADD CONSTRAINT guardian_messages_needs_phone CHECK (status = 'SKIPPED' OR phone IS NOT NULL);
ALTER TABLE guardian_messages ADD CONSTRAINT guardian_messages_attempts CHECK (attempts >= 0);

-- Tenant isolation ---------------------------------------------------------------------------------
ALTER TABLE guardian_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE guardian_messages FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON guardian_messages
  USING (school_id = (SELECT NULLIF(current_setting('app.school_id', true), '')::uuid))
  WITH CHECK (school_id = (SELECT NULLIF(current_setting('app.school_id', true), '')::uuid));

-- Runtime privileges. Messages are never deleted, and once written only their delivery state changes.
GRANT SELECT, INSERT ON guardian_messages TO school_app;
GRANT UPDATE (status, simulated, attempts, last_error, sent_at) ON guardian_messages TO school_app;
