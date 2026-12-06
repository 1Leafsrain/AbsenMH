-- Widens the narrow versions left by ADR 0007 to 0009: notice attachments and cancellation, history of
-- attendance corrections, canteen stock and the second semester start date.

-- AlterEnum
ALTER TYPE "FilePurpose" ADD VALUE 'LEAVE_NOTE';

-- AlterTable
ALTER TABLE "academic_years" ADD COLUMN "second_semester_start" DATE;
ALTER TABLE "academic_years" ADD CONSTRAINT academic_years_second_semester
  CHECK (second_semester_start IS NULL OR (second_semester_start > start_date AND second_semester_start <= end_date));

ALTER TABLE "canteen_items" ADD COLUMN "stock" INTEGER;
ALTER TABLE "canteen_items" ADD CONSTRAINT canteen_items_stock CHECK (stock IS NULL OR (stock >= 0 AND stock <= 100000));

ALTER TABLE "canteen_order_items" ADD COLUMN "item_id" UUID;

ALTER TABLE "leave_requests" ADD COLUMN "file_id" UUID,
  ADD COLUMN "cancelled_at" TIMESTAMP(3),
  ADD COLUMN "cancelled_by_user_id" UUID;
ALTER TABLE "leave_requests" ADD CONSTRAINT leave_requests_cancel
  CHECK ((cancelled_at IS NULL) = (cancelled_by_user_id IS NULL) AND (cancelled_at IS NULL OR status = 'APPROVED'));

ALTER TABLE "attendance_marks" ADD COLUMN "leave_request_id" UUID;

-- CreateTable
CREATE TABLE "attendance_revisions" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "mark_id" UUID NOT NULL,
    "previous_status" "AttendanceStatus" NOT NULL,
    "previous_note" TEXT,
    "new_status" "AttendanceStatus" NOT NULL,
    "new_note" TEXT,
    "changed_by_user_id" UUID NOT NULL,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_revisions_pkey" PRIMARY KEY ("id")
);

-- A mark needs its (school_id, id) pair to be a foreign key target.
CREATE UNIQUE INDEX "attendance_marks_school_id_id_key" ON "attendance_marks"("school_id", "id");

-- CreateIndex
CREATE INDEX "attendance_marks_school_id_leave_request_id_idx" ON "attendance_marks"("school_id", "leave_request_id");
CREATE INDEX "attendance_revisions_school_id_mark_id_changed_at_idx" ON "attendance_revisions"("school_id", "mark_id", "changed_at");
CREATE INDEX "leave_requests_file" ON "leave_requests"("school_id", "file_id");

-- AddForeignKey
ALTER TABLE "attendance_revisions" ADD CONSTRAINT "attendance_revisions_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendance_revisions" ADD CONSTRAINT "attendance_revisions_school_id_mark_id_fkey" FOREIGN KEY ("school_id", "mark_id") REFERENCES "attendance_marks"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendance_marks" ADD CONSTRAINT "attendance_marks_school_id_leave_request_id_fkey" FOREIGN KEY ("school_id", "leave_request_id") REFERENCES "leave_requests"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_school_id_file_id_fkey" FOREIGN KEY ("school_id", "file_id") REFERENCES "files"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- Tenant isolation
ALTER TABLE attendance_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_revisions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON attendance_revisions
  USING (school_id = (SELECT NULLIF(current_setting('app.school_id', true), '')::uuid))
  WITH CHECK (school_id = (SELECT NULLIF(current_setting('app.school_id', true), '')::uuid));

-- Corrections are added and read, never changed or removed.
GRANT SELECT, INSERT ON attendance_revisions TO school_app;
