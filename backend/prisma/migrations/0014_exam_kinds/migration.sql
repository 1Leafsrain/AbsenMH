-- Exam kinds for the report card: every exam is a daily exam (ulangan harian), UTS or UAS, for semester 1 or 2 of its
-- class's year. The grade book gains a fourth component, DAILY ("Harian"), that holds the average of the semester's
-- daily exams next to the hand-entered ASSIGNMENT ("Tugas"), with its own weight.

-- CreateEnum
CREATE TYPE "ExamKind" AS ENUM ('DAILY', 'MIDTERM', 'FINAL');

-- AlterEnum: the new component is not used in this migration, so adding it inside the transaction is safe.
ALTER TYPE "GradeComponent" ADD VALUE 'DAILY' BEFORE 'MIDTERM';

-- Exams ------------------------------------------------------------------------------------------
ALTER TABLE "exams" ADD COLUMN "kind" "ExamKind", ADD COLUMN "semester" INTEGER;

-- Existing exams: the kind is read from the title (UTS/PTS or "tengah semester" is UTS; UAS/PAS/PAT, "akhir semester"
-- or "ujian semester" is UAS; anything else is a daily exam). The semester follows the year's second-semester start
-- when the school has set it, otherwise the calendar (July to December is semester 1). Row-level security applies to
-- this role too, so each school is handled under its own scope. Teachers can correct both afterwards.
DO $$
DECLARE school uuid;
BEGIN
  FOR school IN SELECT id FROM schools LOOP
    PERFORM set_config('app.school_id', school::text, true);
    UPDATE exams e
    SET kind = CASE
          WHEN e.title ~* '\m(uts|pts)\M|tengah semester' THEN 'MIDTERM'::"ExamKind"
          WHEN e.title ~* '\m(uas|pas|pat)\M|akhir semester|akhir tahun|ujian semester' THEN 'FINAL'::"ExamKind"
          ELSE 'DAILY'::"ExamKind"
        END,
        semester = CASE
          WHEN y.second_semester_start IS NOT NULL THEN CASE WHEN e.date >= y.second_semester_start THEN 2 ELSE 1 END
          WHEN extract(month FROM e.date) >= 7 THEN 1
          ELSE 2
        END
    FROM classes c
    JOIN academic_years y ON y.school_id = c.school_id AND y.id = c.academic_year_id
    WHERE e.school_id = school AND c.school_id = e.school_id AND c.id = e.class_id;
  END LOOP;
  PERFORM set_config('app.school_id', '', true);
END $$;

ALTER TABLE "exams" ALTER COLUMN "kind" SET NOT NULL, ALTER COLUMN "semester" SET NOT NULL;
ALTER TABLE exams ADD CONSTRAINT exams_semester CHECK (semester IN (1, 2));

-- Grade weights: a fourth weight. Schools that set weights keep their final grades: the daily weight starts at 0.
ALTER TABLE "school_settings" ADD COLUMN "weight_daily" INTEGER;

DO $$
DECLARE school uuid;
BEGIN
  FOR school IN SELECT id FROM schools LOOP
    PERFORM set_config('app.school_id', school::text, true);
    UPDATE school_settings SET weight_daily = 0 WHERE school_id = school AND weight_assignment IS NOT NULL;
  END LOOP;
  PERFORM set_config('app.school_id', '', true);
END $$;

ALTER TABLE school_settings DROP CONSTRAINT school_settings_weights;
ALTER TABLE school_settings ADD CONSTRAINT school_settings_weights CHECK (
  (num_nonnulls(weight_assignment, weight_daily, weight_midterm, weight_final) = 0
    OR (num_nulls(weight_assignment, weight_daily, weight_midterm, weight_final) = 0
      AND weight_assignment >= 0 AND weight_daily >= 0 AND weight_midterm >= 0 AND weight_final >= 0
      AND weight_assignment + weight_daily + weight_midterm + weight_final = 100))
  AND (passing_score IS NULL OR passing_score BETWEEN 0 AND 100));
