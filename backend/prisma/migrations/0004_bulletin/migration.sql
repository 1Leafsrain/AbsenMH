-- Announcements and the school agenda.
CREATE TYPE "Audience" AS ENUM ('ALL', 'TEACHER', 'STUDENT', 'GUARDIAN');
CREATE TYPE "EventCategory" AS ENUM ('ACTIVITY', 'MEETING', 'EXAM', 'HOLIDAY');

CREATE TABLE "announcements" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "audience" "Audience" NOT NULL DEFAULT 'ALL',
    "important" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "agenda_events" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "location" TEXT,
    "category" "EventCategory" NOT NULL,
    "audience" "Audience" NOT NULL DEFAULT 'ALL',
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "start_time" TEXT,
    "end_time" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "agenda_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "announcements_school_id_id_key" ON "announcements"("school_id", "id");
CREATE INDEX "announcements_school_id_created_at_id_idx" ON "announcements"("school_id", "created_at", "id");
CREATE UNIQUE INDEX "agenda_events_school_id_id_key" ON "agenda_events"("school_id", "id");
CREATE INDEX "agenda_events_school_id_start_date_id_idx" ON "agenda_events"("school_id", "start_date", "id");
CREATE INDEX "agenda_events_school_id_end_date_idx" ON "agenda_events"("school_id", "end_date");

ALTER TABLE "announcements" ADD CONSTRAINT "announcements_school_id_fkey"
  FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "agenda_events" ADD CONSTRAINT "agenda_events_school_id_fkey"
  FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Integrity
ALTER TABLE agenda_events ADD CONSTRAINT agenda_events_dates CHECK (end_date >= start_date);
ALTER TABLE agenda_events ADD CONSTRAINT agenda_events_times CHECK (
  (start_time IS NULL OR start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
  AND (end_time IS NULL OR (start_time IS NOT NULL AND end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'))
);

-- Tenant isolation
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['announcements', 'agenda_events'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (school_id = (SELECT NULLIF(current_setting(''app.school_id'', true), '''')::uuid))
         WITH CHECK (school_id = (SELECT NULLIF(current_setting(''app.school_id'', true), '''')::uuid))', t);
  END LOOP;
END $$;

-- Administrators can remove these entries; the audit log keeps the record of the removal.
GRANT SELECT, INSERT, UPDATE, DELETE ON announcements, agenda_events TO school_app;
