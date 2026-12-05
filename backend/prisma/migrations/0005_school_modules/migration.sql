-- CreateEnum
CREATE TYPE "MaterialKind" AS ENUM ('MATERIAL', 'ASSIGNMENT', 'MODULE');

-- CreateEnum
CREATE TYPE "GradeComponent" AS ENUM ('ASSIGNMENT', 'MIDTERM', 'FINAL');

-- CreateEnum
CREATE TYPE "RecordKind" AS ENUM ('ACADEMIC', 'NON_ACADEMIC');

-- CreateEnum
CREATE TYPE "ApplicantStatus" AS ENUM ('REGISTERED', 'VERIFIED', 'ACCEPTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ElectionKind" AS ENUM ('CHAIR', 'FAVORITE_TEACHER');

-- CreateEnum
CREATE TYPE "BillStatus" AS ENUM ('UNPAID', 'PAID');

-- CreateTable
CREATE TABLE "subjects" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lessons" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "room" TEXT,

    CONSTRAINT "lessons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "materials" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "kind" "MaterialKind" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "link_url" TEXT,
    "due_date" DATE,
    "subject_id" UUID NOT NULL,
    "class_id" UUID,
    "author_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "questions" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "grade_level" INTEGER NOT NULL,
    "prompt" TEXT NOT NULL,
    "option_a" TEXT NOT NULL,
    "option_b" TEXT NOT NULL,
    "option_c" TEXT NOT NULL,
    "option_d" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "author_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exams" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "subject_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "author_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_questions" (
    "school_id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "exam_questions_pkey" PRIMARY KEY ("school_id","exam_id","question_id")
);

-- CreateTable
CREATE TABLE "exam_attempts" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "answers" JSONB NOT NULL,
    "correct" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "score" INTEGER NOT NULL,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grades" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "semester" INTEGER NOT NULL,
    "component" "GradeComponent" NOT NULL,
    "score" INTEGER NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "grades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_settings" (
    "school_id" UUID NOT NULL,
    "exam_card_title" TEXT,
    "exam_card_note" TEXT,
    "exam_card_signer" TEXT,

    CONSTRAINT "school_settings_pkey" PRIMARY KEY ("school_id")
);

-- CreateTable
CREATE TABLE "student_records" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "kind" "RecordKind" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "date" DATE NOT NULL,

    CONSTRAINT "student_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "applicants" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "birth_date" DATE,
    "previous_school" TEXT,
    "parent_name" TEXT,
    "parent_phone" TEXT,
    "note" TEXT,
    "status" "ApplicantStatus" NOT NULL DEFAULT 'REGISTERED',
    "student_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "applicants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "archive_documents" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "link_url" TEXT,
    "date" DATE NOT NULL,

    CONSTRAINT "archive_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "books" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "author" TEXT,
    "description" TEXT,
    "grade_level" INTEGER,
    "link_url" TEXT NOT NULL,

    CONSTRAINT "books_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "canteen_items" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "description" TEXT,
    "available" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "canteen_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "elections" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "ElectionKind" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,

    CONSTRAINT "elections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidates" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "election_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "statement" TEXT,
    "votes" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "candidates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "election_voters" (
    "school_id" UUID NOT NULL,
    "election_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,

    CONSTRAINT "election_voters_pkey" PRIMARY KEY ("school_id","election_id","user_id")
);

-- CreateTable
CREATE TABLE "counseling_tickets" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "topic" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "reply" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "replied_at" TIMESTAMP(3),

    CONSTRAINT "counseling_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "extracurriculars" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "schedule" TEXT,
    "coach" TEXT,

    CONSTRAINT "extracurriculars_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "extracurricular_members" (
    "school_id" UUID NOT NULL,
    "extracurricular_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,

    CONSTRAINT "extracurricular_members_pkey" PRIMARY KEY ("school_id","extracurricular_id","student_id")
);

-- CreateTable
CREATE TABLE "achievements" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "holder" TEXT NOT NULL,
    "level" TEXT,
    "description" TEXT,
    "date" DATE NOT NULL,
    "student_id" UUID,

    CONSTRAINT "achievements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_rules" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,

    CONSTRAINT "school_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partnerships" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "partner_name" TEXT NOT NULL,
    "kind" TEXT,
    "description" TEXT,
    "link_url" TEXT,
    "start_date" DATE NOT NULL,
    "end_date" DATE,

    CONSTRAINT "partnerships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bills" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "due_date" DATE NOT NULL,
    "status" "BillStatus" NOT NULL DEFAULT 'UNPAID',
    "paid_at" TIMESTAMP(3),
    "paid_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bills_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subjects_school_id_id_key" ON "subjects"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_school_id_code_key" ON "subjects"("school_id", "code");

-- CreateIndex
CREATE INDEX "lessons_school_id_class_id_weekday_idx" ON "lessons"("school_id", "class_id", "weekday");

-- CreateIndex
CREATE INDEX "lessons_school_id_teacher_id_weekday_idx" ON "lessons"("school_id", "teacher_id", "weekday");

-- CreateIndex
CREATE INDEX "lessons_school_id_subject_id_idx" ON "lessons"("school_id", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "lessons_school_id_id_key" ON "lessons"("school_id", "id");

-- CreateIndex
CREATE INDEX "materials_school_id_class_id_idx" ON "materials"("school_id", "class_id");

-- CreateIndex
CREATE INDEX "materials_school_id_subject_id_idx" ON "materials"("school_id", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "materials_school_id_id_key" ON "materials"("school_id", "id");

-- CreateIndex
CREATE INDEX "questions_school_id_subject_id_idx" ON "questions"("school_id", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "questions_school_id_id_key" ON "questions"("school_id", "id");

-- CreateIndex
CREATE INDEX "exams_school_id_class_id_date_idx" ON "exams"("school_id", "class_id", "date");

-- CreateIndex
CREATE INDEX "exams_school_id_subject_id_idx" ON "exams"("school_id", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "exams_school_id_id_key" ON "exams"("school_id", "id");

-- CreateIndex
CREATE INDEX "exam_questions_school_id_question_id_idx" ON "exam_questions"("school_id", "question_id");

-- CreateIndex
CREATE INDEX "exam_attempts_school_id_student_id_idx" ON "exam_attempts"("school_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "exam_attempts_school_id_exam_id_student_id_key" ON "exam_attempts"("school_id", "exam_id", "student_id");

-- CreateIndex
CREATE INDEX "grades_school_id_academic_year_id_semester_idx" ON "grades"("school_id", "academic_year_id", "semester");

-- CreateIndex
CREATE INDEX "grades_school_id_subject_id_idx" ON "grades"("school_id", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "grades_school_id_student_id_subject_id_academic_year_id_sem_key" ON "grades"("school_id", "student_id", "subject_id", "academic_year_id", "semester", "component");

-- CreateIndex
CREATE INDEX "student_records_school_id_student_id_idx" ON "student_records"("school_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_records_school_id_id_key" ON "student_records"("school_id", "id");

-- CreateIndex
CREATE INDEX "applicants_school_id_created_at_idx" ON "applicants"("school_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "applicants_school_id_id_key" ON "applicants"("school_id", "id");

-- CreateIndex
CREATE INDEX "archive_documents_school_id_date_idx" ON "archive_documents"("school_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "archive_documents_school_id_id_key" ON "archive_documents"("school_id", "id");

-- CreateIndex
CREATE INDEX "books_school_id_grade_level_title_idx" ON "books"("school_id", "grade_level", "title");

-- CreateIndex
CREATE UNIQUE INDEX "books_school_id_id_key" ON "books"("school_id", "id");

-- CreateIndex
CREATE INDEX "canteen_items_school_id_name_idx" ON "canteen_items"("school_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "canteen_items_school_id_id_key" ON "canteen_items"("school_id", "id");

-- CreateIndex
CREATE INDEX "elections_school_id_end_date_idx" ON "elections"("school_id", "end_date");

-- CreateIndex
CREATE UNIQUE INDEX "elections_school_id_id_key" ON "elections"("school_id", "id");

-- CreateIndex
CREATE INDEX "candidates_school_id_election_id_idx" ON "candidates"("school_id", "election_id");

-- CreateIndex
CREATE UNIQUE INDEX "candidates_school_id_id_key" ON "candidates"("school_id", "id");

-- CreateIndex
CREATE INDEX "counseling_tickets_school_id_student_id_idx" ON "counseling_tickets"("school_id", "student_id");

-- CreateIndex
CREATE INDEX "counseling_tickets_school_id_created_at_idx" ON "counseling_tickets"("school_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "counseling_tickets_school_id_id_key" ON "counseling_tickets"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "extracurriculars_school_id_id_key" ON "extracurriculars"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "extracurriculars_school_id_name_key" ON "extracurriculars"("school_id", "name");

-- CreateIndex
CREATE INDEX "extracurricular_members_school_id_student_id_idx" ON "extracurricular_members"("school_id", "student_id");

-- CreateIndex
CREATE INDEX "achievements_school_id_date_idx" ON "achievements"("school_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "achievements_school_id_id_key" ON "achievements"("school_id", "id");

-- CreateIndex
CREATE INDEX "school_rules_school_id_position_idx" ON "school_rules"("school_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "school_rules_school_id_id_key" ON "school_rules"("school_id", "id");

-- CreateIndex
CREATE INDEX "partnerships_school_id_start_date_idx" ON "partnerships"("school_id", "start_date");

-- CreateIndex
CREATE UNIQUE INDEX "partnerships_school_id_id_key" ON "partnerships"("school_id", "id");

-- CreateIndex
CREATE INDEX "bills_school_id_student_id_idx" ON "bills"("school_id", "student_id");

-- CreateIndex
CREATE INDEX "bills_school_id_status_due_date_idx" ON "bills"("school_id", "status", "due_date");

-- CreateIndex
CREATE UNIQUE INDEX "bills_school_id_id_key" ON "bills"("school_id", "id");

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_school_id_class_id_fkey" FOREIGN KEY ("school_id", "class_id") REFERENCES "classes"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_school_id_subject_id_fkey" FOREIGN KEY ("school_id", "subject_id") REFERENCES "subjects"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_school_id_teacher_id_fkey" FOREIGN KEY ("school_id", "teacher_id") REFERENCES "teachers"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_school_id_subject_id_fkey" FOREIGN KEY ("school_id", "subject_id") REFERENCES "subjects"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_school_id_class_id_fkey" FOREIGN KEY ("school_id", "class_id") REFERENCES "classes"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_school_id_subject_id_fkey" FOREIGN KEY ("school_id", "subject_id") REFERENCES "subjects"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_school_id_subject_id_fkey" FOREIGN KEY ("school_id", "subject_id") REFERENCES "subjects"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_school_id_class_id_fkey" FOREIGN KEY ("school_id", "class_id") REFERENCES "classes"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_questions" ADD CONSTRAINT "exam_questions_school_id_exam_id_fkey" FOREIGN KEY ("school_id", "exam_id") REFERENCES "exams"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_questions" ADD CONSTRAINT "exam_questions_school_id_question_id_fkey" FOREIGN KEY ("school_id", "question_id") REFERENCES "questions"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_school_id_exam_id_fkey" FOREIGN KEY ("school_id", "exam_id") REFERENCES "exams"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grades" ADD CONSTRAINT "grades_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grades" ADD CONSTRAINT "grades_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grades" ADD CONSTRAINT "grades_school_id_subject_id_fkey" FOREIGN KEY ("school_id", "subject_id") REFERENCES "subjects"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grades" ADD CONSTRAINT "grades_school_id_academic_year_id_fkey" FOREIGN KEY ("school_id", "academic_year_id") REFERENCES "academic_years"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_settings" ADD CONSTRAINT "school_settings_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_records" ADD CONSTRAINT "student_records_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_records" ADD CONSTRAINT "student_records_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applicants" ADD CONSTRAINT "applicants_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applicants" ADD CONSTRAINT "applicants_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "archive_documents" ADD CONSTRAINT "archive_documents_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "books" ADD CONSTRAINT "books_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canteen_items" ADD CONSTRAINT "canteen_items_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "elections" ADD CONSTRAINT "elections_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidates" ADD CONSTRAINT "candidates_school_id_election_id_fkey" FOREIGN KEY ("school_id", "election_id") REFERENCES "elections"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "election_voters" ADD CONSTRAINT "election_voters_school_id_election_id_fkey" FOREIGN KEY ("school_id", "election_id") REFERENCES "elections"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "counseling_tickets" ADD CONSTRAINT "counseling_tickets_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "counseling_tickets" ADD CONSTRAINT "counseling_tickets_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "extracurriculars" ADD CONSTRAINT "extracurriculars_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "extracurricular_members" ADD CONSTRAINT "extracurricular_members_school_id_extracurricular_id_fkey" FOREIGN KEY ("school_id", "extracurricular_id") REFERENCES "extracurriculars"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "extracurricular_members" ADD CONSTRAINT "extracurricular_members_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "achievements" ADD CONSTRAINT "achievements_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "achievements" ADD CONSTRAINT "achievements_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_rules" ADD CONSTRAINT "school_rules_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partnerships" ADD CONSTRAINT "partnerships_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bills" ADD CONSTRAINT "bills_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bills" ADD CONSTRAINT "bills_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Integrity rules Prisma cannot express.
ALTER TABLE lessons ADD CONSTRAINT lessons_slot CHECK (
  weekday BETWEEN 1 AND 7
  AND start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  AND end_time > start_time);
ALTER TABLE exams ADD CONSTRAINT exams_window CHECK (end_time > start_time);
ALTER TABLE questions ADD CONSTRAINT questions_answer CHECK (answer IN ('A', 'B', 'C', 'D') AND grade_level BETWEEN 1 AND 12);
ALTER TABLE grades ADD CONSTRAINT grades_range CHECK (score BETWEEN 0 AND 100 AND semester IN (1, 2));
ALTER TABLE canteen_items ADD CONSTRAINT canteen_items_price CHECK (price >= 0);
ALTER TABLE bills ADD CONSTRAINT bills_amount CHECK (amount > 0);
ALTER TABLE elections ADD CONSTRAINT elections_dates CHECK (end_date >= start_date);

-- Tenant isolation
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'subjects', 'lessons', 'materials', 'questions', 'exams', 'exam_questions', 'exam_attempts', 'grades',
    'school_settings', 'student_records', 'applicants', 'archive_documents', 'books', 'canteen_items', 'elections',
    'candidates', 'election_voters', 'counseling_tickets', 'extracurriculars', 'extracurricular_members',
    'achievements', 'school_rules', 'partnerships', 'bills'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (school_id = (SELECT NULLIF(current_setting(''app.school_id'', true), '''')::uuid))
         WITH CHECK (school_id = (SELECT NULLIF(current_setting(''app.school_id'', true), '''')::uuid))', t);
  END LOOP;
END $$;

-- Runtime privileges. Submissions and the voter list are append-only.
GRANT SELECT, INSERT ON exam_attempts, election_voters TO school_app;
GRANT SELECT, INSERT, UPDATE ON grades, school_settings, counseling_tickets TO school_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  subjects, lessons, materials, questions, exams, exam_questions, student_records, applicants, archive_documents,
  books, canteen_items, elections, candidates, extracurriculars, extracurricular_members, achievements,
  school_rules, partnerships, bills
  TO school_app;
