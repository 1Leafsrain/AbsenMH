-- Question papers ("paket soal"): the question bank lists papers per subject, and each paper holds its questions in
-- order, made together like one form. Every existing question is moved into a paper of its subject, grade and author,
-- so no question is lost and exams that use them keep working.

-- CreateTable
CREATE TABLE "question_sets" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "grade_level" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "author_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_sets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "question_sets_school_id_subject_id_idx" ON "question_sets"("school_id", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "question_sets_school_id_id_key" ON "question_sets"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "question_sets_school_id_id_subject_id_grade_level_key" ON "question_sets"("school_id", "id", "subject_id", "grade_level");

-- AddForeignKey
ALTER TABLE "question_sets" ADD CONSTRAINT "question_sets_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_sets" ADD CONSTRAINT "question_sets_school_id_subject_id_fkey" FOREIGN KEY ("school_id", "subject_id") REFERENCES "subjects"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE question_sets ADD CONSTRAINT question_sets_shape CHECK (
  grade_level BETWEEN 1 AND 12
  AND char_length(btrim(title)) BETWEEN 1 AND 150
  AND (description IS NULL OR char_length(description) <= 1000)
);

-- Tenant isolation ---------------------------------------------------------------------------------
ALTER TABLE question_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_sets FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON question_sets
  USING (school_id = (SELECT NULLIF(current_setting('app.school_id', true), '')::uuid))
  WITH CHECK (school_id = (SELECT NULLIF(current_setting('app.school_id', true), '')::uuid));

-- Runtime privileges: papers are created, edited and deleted like the questions they hold.
GRANT SELECT, INSERT, UPDATE, DELETE ON question_sets TO school_app;

-- Questions join a paper --------------------------------------------------------------------------
ALTER TABLE "questions" ADD COLUMN "set_id" UUID, ADD COLUMN "position" INTEGER;

-- Existing questions: one paper per school, subject, grade and author, in the order they were written. Row-level
-- security applies to this role too, so each school is handled under its own scope.
DO $$
DECLARE school uuid;
BEGIN
  FOR school IN SELECT id FROM schools LOOP
    PERFORM set_config('app.school_id', school::text, true);

    INSERT INTO question_sets (id, school_id, subject_id, grade_level, title, description, author_user_id, created_at, updated_at)
    SELECT gen_random_uuid(), school_id, subject_id, grade_level, 'Kumpulan soal kelas ' || grade_level,
           'Soal yang dibuat sebelum ada paket soal, dikumpulkan otomatis per mata pelajaran, tingkat kelas, dan pembuat.',
           author_user_id, min(created_at), min(created_at)
    FROM questions
    WHERE school_id = school
    GROUP BY school_id, subject_id, grade_level, author_user_id;

    UPDATE questions q
    SET set_id = placed.set_id, position = placed.position
    FROM (
      SELECT q2.id, s.id AS set_id,
             row_number() OVER (PARTITION BY s.id ORDER BY q2.created_at, q2.id)::int AS position
      FROM questions q2
      JOIN question_sets s
        ON s.school_id = q2.school_id AND s.subject_id = q2.subject_id
       AND s.grade_level = q2.grade_level AND s.author_user_id = q2.author_user_id
      WHERE q2.school_id = school
    ) AS placed
    WHERE q.id = placed.id;
  END LOOP;
  PERFORM set_config('app.school_id', '', true);
END $$;

ALTER TABLE "questions" ALTER COLUMN "set_id" SET NOT NULL, ALTER COLUMN "position" SET NOT NULL;
ALTER TABLE questions ADD CONSTRAINT questions_position CHECK (position >= 1);

-- CreateIndex
CREATE INDEX "questions_school_id_set_id_position_idx" ON "questions"("school_id", "set_id", "position");

-- AddForeignKey: a question carries its paper's subject and grade; changing the paper's grade moves them along.
ALTER TABLE "questions" ADD CONSTRAINT "questions_school_id_set_id_subject_id_grade_level_fkey" FOREIGN KEY ("school_id", "set_id", "subject_id", "grade_level") REFERENCES "question_sets"("school_id", "id", "subject_id", "grade_level") ON DELETE RESTRICT ON UPDATE CASCADE;
