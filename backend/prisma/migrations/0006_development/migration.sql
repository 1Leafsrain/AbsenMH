-- CreateEnum
CREATE TYPE "FilePurpose" AS ENUM ('STUDENT_PHOTO', 'ATTACHMENT', 'SUBMISSION', 'PAYMENT_PROOF');

-- CreateEnum
CREATE TYPE "QuestionKind" AS ENUM ('CHOICE', 'ESSAY');

-- CreateEnum
CREATE TYPE "LoanStatus" AS ENUM ('REQUESTED', 'BORROWED', 'RETURNED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'READY', 'COMPLETED', 'CANCELLED');

-- AlterTable
ALTER TABLE "agenda_events" ADD COLUMN     "attachment_file_id" UUID,
ADD COLUMN     "image_file_id" UUID,
ADD COLUMN     "remind_days" INTEGER,
ADD COLUMN     "series_id" UUID;

-- AlterTable
ALTER TABLE "announcements" ADD COLUMN     "attachment_file_id" UUID,
ADD COLUMN     "image_file_id" UUID;

-- AlterTable
ALTER TABLE "applicants" ADD COLUMN     "consent_at" TIMESTAMP(3),
ADD COLUMN     "registration_code" TEXT;

-- AlterTable
ALTER TABLE "archive_documents" ADD COLUMN     "file_id" UUID;

-- AlterTable
ALTER TABLE "books" ADD COLUMN     "copies" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "file_id" UUID,
ALTER COLUMN "link_url" DROP NOT NULL;

-- AlterTable
ALTER TABLE "classes" ADD COLUMN     "major_id" UUID;

-- AlterTable
ALTER TABLE "exam_attempts" ADD COLUMN     "collected" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "essay_count" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "materials" ADD COLUMN     "file_id" UUID;

-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "kind" "QuestionKind" NOT NULL DEFAULT 'CHOICE',
ALTER COLUMN "option_a" DROP NOT NULL,
ALTER COLUMN "option_b" DROP NOT NULL,
ALTER COLUMN "option_c" DROP NOT NULL,
ALTER COLUMN "option_d" DROP NOT NULL,
ALTER COLUMN "answer" DROP NOT NULL;

-- AlterTable
ALTER TABLE "school_settings" ADD COLUMN     "passing_score" INTEGER,
ADD COLUMN     "payment_info" TEXT,
ADD COLUMN     "ppdb_note" TEXT,
ADD COLUMN     "ppdb_open" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "report_signer" TEXT,
ADD COLUMN     "weight_assignment" INTEGER,
ADD COLUMN     "weight_final" INTEGER,
ADD COLUMN     "weight_midterm" INTEGER;

-- AlterTable
ALTER TABLE "students" ADD COLUMN     "photo_file_id" UUID;

-- CreateTable
CREATE TABLE "files" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "purpose" "FilePurpose" NOT NULL,
    "name" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "content" BYTEA NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "majors" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "majors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_sessions" (
    "school_id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leave_count" INTEGER NOT NULL DEFAULT 0,
    "draft" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "exam_sessions_pkey" PRIMARY KEY ("school_id","exam_id","student_id")
);

-- CreateTable
CREATE TABLE "essay_scores" (
    "school_id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "score" INTEGER NOT NULL,
    "scored_by_user_id" UUID NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "essay_scores_pkey" PRIMARY KEY ("school_id","attempt_id","question_id")
);

-- CreateTable
CREATE TABLE "report_notes" (
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "semester" INTEGER NOT NULL,
    "note" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "report_notes_pkey" PRIMARY KEY ("school_id","student_id","academic_year_id","semester")
);

-- CreateTable
CREATE TABLE "submissions" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "text" TEXT,
    "file_id" UUID,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "score" INTEGER,
    "feedback" TEXT,
    "graded_at" TIMESTAMP(3),
    "graded_by_user_id" UUID,

    CONSTRAINT "submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "book_loans" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "status" "LoanStatus" NOT NULL DEFAULT 'REQUESTED',
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "borrowed_on" DATE,
    "due_date" DATE,
    "returned_on" DATE,

    CONSTRAINT "book_loans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_confirmations" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "bill_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "note" TEXT,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "submitted_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMP(3),
    "review_note" TEXT,

    CONSTRAINT "payment_confirmations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "canteen_orders" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "orderer_name" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "total" INTEGER NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "canteen_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "canteen_order_items" (
    "school_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "canteen_order_items_pkey" PRIMARY KEY ("school_id","order_id","position")
);

-- CreateTable
CREATE TABLE "notification_reads" (
    "school_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "read_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_reads_pkey" PRIMARY KEY ("school_id","user_id","key")
);

-- CreateIndex
CREATE INDEX "files_school_id_owner_user_id_created_at_idx" ON "files"("school_id", "owner_user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "files_school_id_id_key" ON "files"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "majors_school_id_id_key" ON "majors"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "majors_school_id_code_key" ON "majors"("school_id", "code");

-- CreateIndex
CREATE INDEX "exam_sessions_school_id_student_id_idx" ON "exam_sessions"("school_id", "student_id");

-- CreateIndex
CREATE INDEX "essay_scores_school_id_question_id_idx" ON "essay_scores"("school_id", "question_id");

-- CreateIndex
CREATE INDEX "report_notes_school_id_academic_year_id_idx" ON "report_notes"("school_id", "academic_year_id");

-- CreateIndex
CREATE INDEX "submissions_school_id_student_id_idx" ON "submissions"("school_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "submissions_school_id_id_key" ON "submissions"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "submissions_school_id_material_id_student_id_key" ON "submissions"("school_id", "material_id", "student_id");

-- CreateIndex
CREATE INDEX "book_loans_school_id_book_id_status_idx" ON "book_loans"("school_id", "book_id", "status");

-- CreateIndex
CREATE INDEX "book_loans_school_id_student_id_idx" ON "book_loans"("school_id", "student_id");

-- CreateIndex
CREATE INDEX "book_loans_school_id_status_requested_at_idx" ON "book_loans"("school_id", "status", "requested_at");

-- CreateIndex
CREATE UNIQUE INDEX "book_loans_school_id_id_key" ON "book_loans"("school_id", "id");

-- CreateIndex
CREATE INDEX "payment_confirmations_school_id_bill_id_idx" ON "payment_confirmations"("school_id", "bill_id");

-- CreateIndex
CREATE INDEX "payment_confirmations_school_id_status_created_at_idx" ON "payment_confirmations"("school_id", "status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_confirmations_school_id_id_key" ON "payment_confirmations"("school_id", "id");

-- CreateIndex
CREATE INDEX "canteen_orders_school_id_user_id_created_at_idx" ON "canteen_orders"("school_id", "user_id", "created_at");

-- CreateIndex
CREATE INDEX "canteen_orders_school_id_status_created_at_idx" ON "canteen_orders"("school_id", "status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "canteen_orders_school_id_id_key" ON "canteen_orders"("school_id", "id");

-- CreateIndex
CREATE INDEX "agenda_events_school_id_series_id_idx" ON "agenda_events"("school_id", "series_id");

-- CreateIndex
CREATE UNIQUE INDEX "applicants_school_id_registration_code_key" ON "applicants"("school_id", "registration_code");

-- CreateIndex
CREATE UNIQUE INDEX "exam_attempts_school_id_id_key" ON "exam_attempts"("school_id", "id");

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_school_id_photo_file_id_fkey" FOREIGN KEY ("school_id", "photo_file_id") REFERENCES "files"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_school_id_major_id_fkey" FOREIGN KEY ("school_id", "major_id") REFERENCES "majors"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_school_id_image_file_id_fkey" FOREIGN KEY ("school_id", "image_file_id") REFERENCES "files"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_school_id_attachment_file_id_fkey" FOREIGN KEY ("school_id", "attachment_file_id") REFERENCES "files"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agenda_events" ADD CONSTRAINT "agenda_events_school_id_image_file_id_fkey" FOREIGN KEY ("school_id", "image_file_id") REFERENCES "files"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agenda_events" ADD CONSTRAINT "agenda_events_school_id_attachment_file_id_fkey" FOREIGN KEY ("school_id", "attachment_file_id") REFERENCES "files"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_school_id_file_id_fkey" FOREIGN KEY ("school_id", "file_id") REFERENCES "files"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "archive_documents" ADD CONSTRAINT "archive_documents_school_id_file_id_fkey" FOREIGN KEY ("school_id", "file_id") REFERENCES "files"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "books" ADD CONSTRAINT "books_school_id_file_id_fkey" FOREIGN KEY ("school_id", "file_id") REFERENCES "files"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "files" ADD CONSTRAINT "files_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "majors" ADD CONSTRAINT "majors_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_sessions" ADD CONSTRAINT "exam_sessions_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_sessions" ADD CONSTRAINT "exam_sessions_school_id_exam_id_fkey" FOREIGN KEY ("school_id", "exam_id") REFERENCES "exams"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_sessions" ADD CONSTRAINT "exam_sessions_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "essay_scores" ADD CONSTRAINT "essay_scores_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "essay_scores" ADD CONSTRAINT "essay_scores_school_id_attempt_id_fkey" FOREIGN KEY ("school_id", "attempt_id") REFERENCES "exam_attempts"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "essay_scores" ADD CONSTRAINT "essay_scores_school_id_question_id_fkey" FOREIGN KEY ("school_id", "question_id") REFERENCES "questions"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_notes" ADD CONSTRAINT "report_notes_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_notes" ADD CONSTRAINT "report_notes_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_notes" ADD CONSTRAINT "report_notes_school_id_academic_year_id_fkey" FOREIGN KEY ("school_id", "academic_year_id") REFERENCES "academic_years"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_school_id_material_id_fkey" FOREIGN KEY ("school_id", "material_id") REFERENCES "materials"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_school_id_file_id_fkey" FOREIGN KEY ("school_id", "file_id") REFERENCES "files"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book_loans" ADD CONSTRAINT "book_loans_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book_loans" ADD CONSTRAINT "book_loans_school_id_book_id_fkey" FOREIGN KEY ("school_id", "book_id") REFERENCES "books"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book_loans" ADD CONSTRAINT "book_loans_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_confirmations" ADD CONSTRAINT "payment_confirmations_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_confirmations" ADD CONSTRAINT "payment_confirmations_school_id_bill_id_fkey" FOREIGN KEY ("school_id", "bill_id") REFERENCES "bills"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_confirmations" ADD CONSTRAINT "payment_confirmations_school_id_file_id_fkey" FOREIGN KEY ("school_id", "file_id") REFERENCES "files"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_orders" ADD CONSTRAINT "canteen_orders_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_order_items" ADD CONSTRAINT "canteen_order_items_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_order_items" ADD CONSTRAINT "canteen_order_items_school_id_order_id_fkey" FOREIGN KEY ("school_id", "order_id") REFERENCES "canteen_orders"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_reads" ADD CONSTRAINT "notification_reads_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Integrity rules Prisma cannot express.
ALTER TABLE questions DROP CONSTRAINT questions_answer;
ALTER TABLE questions ADD CONSTRAINT questions_shape CHECK (
  grade_level BETWEEN 1 AND 12
  AND ((kind = 'CHOICE' AND num_nulls(option_a, option_b, option_c, option_d, answer) = 0 AND answer IN ('A', 'B', 'C', 'D'))
    OR (kind = 'ESSAY' AND num_nonnulls(option_a, option_b, option_c, option_d, answer) = 0)));
ALTER TABLE files ADD CONSTRAINT files_size CHECK (size > 0 AND size <= 5242880 AND octet_length(content) = size);
ALTER TABLE books ADD CONSTRAINT books_content CHECK (copies >= 0 AND (copies > 0 OR link_url IS NOT NULL OR file_id IS NOT NULL));
ALTER TABLE agenda_events ADD CONSTRAINT agenda_events_remind CHECK (remind_days BETWEEN 0 AND 30);
ALTER TABLE exam_sessions ADD CONSTRAINT exam_sessions_leaves CHECK (leave_count >= 0);
ALTER TABLE essay_scores ADD CONSTRAINT essay_scores_range CHECK (score BETWEEN 0 AND 100);
ALTER TABLE report_notes ADD CONSTRAINT report_notes_semester CHECK (semester IN (1, 2));
ALTER TABLE submissions ADD CONSTRAINT submissions_content CHECK (
  (text IS NOT NULL OR file_id IS NOT NULL) AND (score IS NULL OR score BETWEEN 0 AND 100));
ALTER TABLE school_settings ADD CONSTRAINT school_settings_weights CHECK (
  (num_nonnulls(weight_assignment, weight_midterm, weight_final) = 0
    OR (num_nulls(weight_assignment, weight_midterm, weight_final) = 0
      AND weight_assignment >= 0 AND weight_midterm >= 0 AND weight_final >= 0
      AND weight_assignment + weight_midterm + weight_final = 100))
  AND (passing_score IS NULL OR passing_score BETWEEN 0 AND 100));
ALTER TABLE canteen_orders ADD CONSTRAINT canteen_orders_total CHECK (total >= 0);
ALTER TABLE canteen_order_items ADD CONSTRAINT canteen_order_items_values CHECK (price >= 0 AND quantity BETWEEN 1 AND 20);

-- At most one open loan per student and book, and one proof waiting per bill.
CREATE UNIQUE INDEX book_loans_one_open ON book_loans (school_id, book_id, student_id) WHERE status IN ('REQUESTED', 'BORROWED');
CREATE UNIQUE INDEX payment_confirmations_one_pending ON payment_confirmations (school_id, bill_id) WHERE status = 'PENDING';

-- Foreign keys to files and majors.
CREATE INDEX students_photo ON students (school_id, photo_file_id) WHERE photo_file_id IS NOT NULL;
CREATE INDEX materials_file ON materials (school_id, file_id) WHERE file_id IS NOT NULL;
CREATE INDEX books_file ON books (school_id, file_id) WHERE file_id IS NOT NULL;
CREATE INDEX archive_documents_file ON archive_documents (school_id, file_id) WHERE file_id IS NOT NULL;
CREATE INDEX announcements_image ON announcements (school_id, image_file_id) WHERE image_file_id IS NOT NULL;
CREATE INDEX announcements_attachment ON announcements (school_id, attachment_file_id) WHERE attachment_file_id IS NOT NULL;
CREATE INDEX agenda_events_image ON agenda_events (school_id, image_file_id) WHERE image_file_id IS NOT NULL;
CREATE INDEX agenda_events_attachment ON agenda_events (school_id, attachment_file_id) WHERE attachment_file_id IS NOT NULL;
CREATE INDEX submissions_file ON submissions (school_id, file_id) WHERE file_id IS NOT NULL;
CREATE INDEX payment_confirmations_file ON payment_confirmations (school_id, file_id);
CREATE INDEX classes_major ON classes (school_id, major_id) WHERE major_id IS NOT NULL;

-- Tenant isolation
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'files', 'majors', 'exam_sessions', 'essay_scores', 'report_notes', 'submissions', 'book_loans',
    'payment_confirmations', 'canteen_orders', 'canteen_order_items', 'notification_reads'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (school_id = (SELECT NULLIF(current_setting(''app.school_id'', true), '''')::uuid))
         WITH CHECK (school_id = (SELECT NULLIF(current_setting(''app.school_id'', true), '''')::uuid))', t);
  END LOOP;
END $$;

-- Runtime privileges. Order lines and read marks are append-only; stored files are never rewritten.
GRANT SELECT, INSERT ON canteen_order_items, notification_reads TO school_app;
GRANT SELECT, INSERT, DELETE ON files TO school_app;
GRANT SELECT, INSERT, UPDATE ON
  exam_sessions, essay_scores, report_notes, submissions, book_loans, payment_confirmations, canteen_orders
  TO school_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON majors TO school_app;
-- A class without any history may now be removed; foreign keys refuse the rest.
GRANT DELETE ON classes TO school_app;
