-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'LATE', 'SICK', 'EXCUSED', 'ABSENT');

-- CreateEnum
CREATE TYPE "LeaveKind" AS ENUM ('SICK', 'EXCUSED');

-- CreateTable
CREATE TABLE "attendance_marks" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "subject_id" UUID,
    "date" DATE NOT NULL,
    "status" "AttendanceStatus" NOT NULL,
    "note" TEXT,
    "recorded_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_marks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_requests" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "kind" "LeaveKind" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "requested_by_user_id" UUID NOT NULL,
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "review_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leave_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attendance_marks_school_id_class_id_date_idx" ON "attendance_marks"("school_id", "class_id", "date");

-- CreateIndex
CREATE INDEX "attendance_marks_school_id_date_idx" ON "attendance_marks"("school_id", "date");

-- CreateIndex
CREATE INDEX "attendance_marks_school_id_subject_id_idx" ON "attendance_marks"("school_id", "subject_id");

-- CreateIndex
-- One daily mark (no subject) and one mark per subject for a student on a date.
CREATE UNIQUE INDEX "attendance_marks_one_per_day" ON "attendance_marks"("school_id", "student_id", "date", "subject_id") NULLS NOT DISTINCT;

-- CreateIndex
CREATE INDEX "leave_requests_school_id_student_id_start_date_idx" ON "leave_requests"("school_id", "student_id", "start_date");

-- CreateIndex
CREATE INDEX "leave_requests_school_id_status_created_at_idx" ON "leave_requests"("school_id", "status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "leave_requests_school_id_id_key" ON "leave_requests"("school_id", "id");

-- AddForeignKey
ALTER TABLE "attendance_marks" ADD CONSTRAINT "attendance_marks_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_marks" ADD CONSTRAINT "attendance_marks_school_id_class_id_fkey" FOREIGN KEY ("school_id", "class_id") REFERENCES "classes"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_marks" ADD CONSTRAINT "attendance_marks_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_marks" ADD CONSTRAINT "attendance_marks_school_id_subject_id_fkey" FOREIGN KEY ("school_id", "subject_id") REFERENCES "subjects"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE leave_requests ADD CONSTRAINT leave_requests_range CHECK (end_date >= start_date AND end_date - start_date < 31);

-- Tenant isolation
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['attendance_marks', 'leave_requests'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (school_id = (SELECT NULLIF(current_setting(''app.school_id'', true), '''')::uuid))
         WITH CHECK (school_id = (SELECT NULLIF(current_setting(''app.school_id'', true), '''')::uuid))', t);
  END LOOP;
END $$;

-- Runtime privileges. A mark is corrected, never removed; only an unreviewed notice can be withdrawn.
GRANT SELECT, INSERT, UPDATE ON attendance_marks TO school_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON leave_requests TO school_app;
