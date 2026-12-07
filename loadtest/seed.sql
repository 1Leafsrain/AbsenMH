-- Synthetic volume for the load test: one school of 10,000 students in 300 classes, with a term of daily
-- attendance, grades, and sessions whose tokens the k6 scenarios already know.
-- Run as the database superuser against the throwaway database `school_load` only, after creating the base
-- school with code LOAD. Needs -v hash=<scrypt hash> (all accounts share one password).
-- Nothing here is real data.
\set ON_ERROR_STOP on
\if :{?hash}
\else
  \echo 'pass -v hash=...'
  \quit
\endif
SELECT current_database() = 'school_load' AS safe \gset
\if :safe
\else
  \echo 'refusing to seed any database but school_load'
  \quit
\endif

BEGIN;
SELECT id AS sid FROM schools WHERE code = 'LOAD' \gset
SELECT id AS yid FROM academic_years WHERE school_id = :'sid' \gset
SELECT u.id AS adminuid FROM users u JOIN memberships m ON m.user_id = u.id
 WHERE m.school_id = :'sid' AND m.role = 'SCHOOL_ADMIN' \gset

-- Subjects
CREATE TEMP TABLE t_subjects AS SELECT g AS n, gen_random_uuid() AS id FROM generate_series(1, 8) g;
INSERT INTO subjects (id, school_id, code, name) SELECT id, :'sid', 'mp' || n, 'Mapel ' || n FROM t_subjects;

-- 300 teachers, each the homeroom teacher of one class
CREATE TEMP TABLE t_teachers AS SELECT g AS n, gen_random_uuid() AS uid, gen_random_uuid() AS tid FROM generate_series(1, 300) g;
INSERT INTO users (id, email, password_hash, full_name) SELECT uid, 'guru' || n || '@load.test', :'hash', 'Guru Uji ' || n FROM t_teachers;
INSERT INTO memberships (id, school_id, user_id, role) SELECT gen_random_uuid(), :'sid', uid, 'TEACHER' FROM t_teachers;
INSERT INTO teachers (id, school_id, user_id, employee_number, full_name) SELECT tid, :'sid', uid, 'GL-' || n, 'Guru Uji ' || n FROM t_teachers;

CREATE TEMP TABLE t_classes AS SELECT g AS n, gen_random_uuid() AS cid FROM generate_series(1, 300) g;
INSERT INTO classes (id, school_id, academic_year_id, name, grade_level, homeroom_teacher_id)
SELECT c.cid, :'sid', :'yid', 'K-' || lpad(c.n::text, 3, '0'), 10 + (c.n - 1) / 100, t.tid FROM t_classes c JOIN t_teachers t ON t.n = c.n;

-- Every class has all eight subjects, taught by its homeroom teacher
INSERT INTO lessons (id, school_id, class_id, subject_id, teacher_id, weekday, start_time, end_time)
SELECT gen_random_uuid(), :'sid', c.cid, s.id, t.tid, 1 + (s.n % 5), lpad((6 + s.n)::text, 2, '0') || ':00', lpad((6 + s.n)::text, 2, '0') || ':45'
FROM t_classes c JOIN t_teachers t ON t.n = c.n CROSS JOIN t_subjects s;

-- 10,000 students, 33 or 34 per class
CREATE TEMP TABLE t_students AS SELECT g AS n, gen_random_uuid() AS stid, gen_random_uuid() AS uid, ((g - 1) % 300) + 1 AS cn FROM generate_series(1, 10000) g;
INSERT INTO users (id, email, password_hash, full_name) SELECT uid, 'siswa' || n || '@load.test', :'hash', 'Siswa Uji ' || n FROM t_students;
INSERT INTO memberships (id, school_id, user_id, role) SELECT gen_random_uuid(), :'sid', uid, 'STUDENT' FROM t_students;
INSERT INTO students (id, school_id, user_id, student_number, full_name)
SELECT stid, :'sid', uid, 'LS-' || lpad(n::text, 5, '0'), 'Siswa Uji ' || n FROM t_students;
INSERT INTO class_students (id, school_id, class_id, student_id, start_date)
SELECT gen_random_uuid(), :'sid', c.cid, s.stid, DATE '2026-07-13' FROM t_students s JOIN t_classes c ON c.n = s.cn;

-- Guardians for the first 3,000 students
CREATE TEMP TABLE t_guardians AS SELECT n, stid, gen_random_uuid() AS uid, gen_random_uuid() AS gid FROM t_students WHERE n <= 3000;
INSERT INTO users (id, email, password_hash, full_name) SELECT uid, 'ortu' || n || '@load.test', :'hash', 'Wali Uji ' || n FROM t_guardians;
INSERT INTO memberships (id, school_id, user_id, role) SELECT gen_random_uuid(), :'sid', uid, 'GUARDIAN' FROM t_guardians;
INSERT INTO guardians (id, school_id, user_id, full_name, phone) SELECT gid, :'sid', uid, 'Wali Uji ' || n, '0800 0000 0000' FROM t_guardians;
INSERT INTO student_guardians (school_id, student_id, guardian_id, relationship, is_primary) SELECT :'sid', stid, gid, 'FATHER', true FROM t_guardians;

-- A term of daily attendance on school days: about 660,000 rows
INSERT INTO attendance_marks (id, school_id, class_id, student_id, subject_id, date, status, recorded_by_user_id, created_at, updated_at)
SELECT gen_random_uuid(), :'sid', c.cid, s.stid, NULL, d::date,
  (CASE WHEN r.v < 0.90 THEN 'PRESENT' WHEN r.v < 0.94 THEN 'LATE' WHEN r.v < 0.96 THEN 'SICK' WHEN r.v < 0.98 THEN 'EXCUSED' ELSE 'ABSENT' END)::"AttendanceStatus",
  :'adminuid', now(), now()
FROM t_students s
JOIN t_classes c ON c.n = s.cn
CROSS JOIN generate_series(DATE '2026-09-01', DATE '2026-12-04', INTERVAL '1 day') d
CROSS JOIN LATERAL (SELECT random() AS v) r
WHERE extract(isodow FROM d) <= 5;

-- Grades for semester 1: 240,000 rows
INSERT INTO grades (id, school_id, student_id, subject_id, academic_year_id, semester, component, score, updated_at)
SELECT gen_random_uuid(), :'sid', s.stid, j.id, :'yid', 1, comp::"GradeComponent", 60 + floor(random() * 40)::int, now()
FROM t_students s CROSS JOIN t_subjects j CROSS JOIN unnest(ARRAY['ASSIGNMENT', 'MIDTERM', 'FINAL']) comp;

-- Bulletin and canteen
INSERT INTO announcements (id, school_id, title, body, audience, important, created_at, updated_at)
SELECT gen_random_uuid(), :'sid', 'Pengumuman uji ' || g, 'Isi pengumuman uji ' || g, 'ALL', g % 10 = 0, now() - (g || ' hours')::interval, now() FROM generate_series(1, 40) g;
INSERT INTO canteen_items (id, school_id, name, price, available, stock)
SELECT gen_random_uuid(), :'sid', 'Menu uji ' || g, 5000 + g * 500, true, CASE WHEN g > 8 THEN 100000 END FROM generate_series(1, 10) g;

-- Sessions with known tokens, so the scenarios can start without thousands of password checks.
-- Token = 'ld-<role>-<n>'; only the hash is stored.
CREATE TEMP TABLE t_tokens AS
  SELECT 'ld-student-' || n AS token, uid FROM t_students
  UNION ALL SELECT 'ld-guardian-' || n, uid FROM t_guardians
  UNION ALL SELECT 'ld-teacher-' || n, uid FROM t_teachers
  UNION ALL SELECT 'ld-admin-1', :'adminuid'::uuid;
INSERT INTO sessions (id, user_id, token_hash, active_membership_id, expires_at)
SELECT gen_random_uuid(), t.uid, encode(sha256(convert_to(t.token, 'UTF8')), 'hex'),
  (SELECT m.id FROM memberships m WHERE m.user_id = t.uid AND m.school_id = :'sid' LIMIT 1), now() + INTERVAL '2 days'
FROM t_tokens t;
COMMIT;

ANALYZE;
SELECT 'students' AS what, count(*) FROM students
UNION ALL SELECT 'attendance_marks', count(*) FROM attendance_marks
UNION ALL SELECT 'grades', count(*) FROM grades
UNION ALL SELECT 'sessions', count(*) FROM sessions;
