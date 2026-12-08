-- Students marking themselves present for the lesson that is running, when their school allows it (ADR 0013).

-- A mark a student made with their own account. A teacher's tick still replaces it.
ALTER TYPE "AttendanceSource" ADD VALUE 'SELF';

-- Off until the school decides that students may use their phones in class.
ALTER TABLE "school_settings" ADD COLUMN "student_check_in" BOOLEAN NOT NULL DEFAULT false;
