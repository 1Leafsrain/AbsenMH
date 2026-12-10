-- Question papers say what they are written for: a daily exam, UTS or UAS. It is a label for finding papers in the
-- question bank; an exam keeps its own kind, chosen when the exam is made.

ALTER TABLE "question_sets" ADD COLUMN "kind" "ExamKind";

-- Existing papers: the kind is read from the title with the same rule as the exams in migration 0014, anything else is
-- a daily exam. Row-level security applies to this role too, so each school is handled under its own scope.
DO $$
DECLARE school uuid;
BEGIN
  FOR school IN SELECT id FROM schools LOOP
    PERFORM set_config('app.school_id', school::text, true);
    UPDATE question_sets
    SET kind = CASE
          WHEN title ~* '\m(uts|pts)\M|tengah semester' THEN 'MIDTERM'::"ExamKind"
          WHEN title ~* '\m(uas|pas|pat)\M|akhir semester|akhir tahun|ujian semester' THEN 'FINAL'::"ExamKind"
          ELSE 'DAILY'::"ExamKind"
        END
    WHERE school_id = school;
  END LOOP;
  PERFORM set_config('app.school_id', '', true);
END $$;

ALTER TABLE "question_sets" ALTER COLUMN "kind" SET NOT NULL;
