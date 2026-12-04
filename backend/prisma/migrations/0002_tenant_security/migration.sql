-- Tenant isolation, runtime privileges and integrity rules Prisma cannot express.
-- Every new tenant table needs: ENABLE + FORCE RLS, a policy, explicit grants and an isolation test.

-- Tenant tables ----------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'memberships', 'students', 'guardians', 'student_guardians', 'teachers',
    'academic_years', 'classes', 'class_students'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (school_id = NULLIF(current_setting(''app.school_id'', true), '''')::uuid)
         WITH CHECK (school_id = NULLIF(current_setting(''app.school_id'', true), '''')::uuid)', t);
  END LOOP;
END $$;

-- A signed-in user may list their own memberships across schools (read only).
CREATE POLICY own_memberships ON memberships FOR SELECT
  USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);

-- Audit log: append-only; a school reads only its own rows. ----------------------
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY audit_read ON audit_logs FOR SELECT
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);
CREATE POLICY audit_insert ON audit_logs FOR INSERT
  WITH CHECK (school_id IS NULL OR school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);

-- Integrity ---------------------------------------------------------------------
CREATE UNIQUE INDEX class_students_one_active ON class_students (school_id, student_id) WHERE end_date IS NULL;
CREATE UNIQUE INDEX academic_years_one_active ON academic_years (school_id) WHERE is_active;
ALTER TABLE academic_years ADD CONSTRAINT academic_years_dates CHECK (end_date > start_date);
ALTER TABLE classes ADD CONSTRAINT classes_grade_level CHECK (grade_level BETWEEN 1 AND 12);
ALTER TABLE users ADD CONSTRAINT users_email_lowercase CHECK (email = lower(email));

-- Runtime role privileges (least privilege: no DELETE where the app never deletes)
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO school_app;
GRANT SELECT, INSERT, UPDATE ON
  schools, users, sessions, memberships, students, guardians, teachers,
  academic_years, classes, class_students
  TO school_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON student_guardians TO school_app;
GRANT SELECT, INSERT ON audit_logs TO school_app;
