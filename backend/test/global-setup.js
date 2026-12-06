// Migrates and empties the dedicated test database. Refuses to touch any other database.
import { execSync } from 'node:child_process';
import { config } from 'dotenv';
import pg from 'pg';
import { loadTestEnv } from './env.js';

export default async function globalSetup() {
  config({ quiet: true });
  const { TEST_DATABASE_URL, TEST_MIGRATION_DATABASE_URL } = process.env;
  for (const url of [TEST_DATABASE_URL, TEST_MIGRATION_DATABASE_URL]) {
    if (!url || new URL(url).pathname !== '/school_test') throw new Error('Tests require the school_test database.');
  }
  loadTestEnv();
  execSync('pnpm exec prisma migrate deploy', {
    stdio: 'pipe',
    env: { ...process.env, MIGRATION_DATABASE_URL: TEST_MIGRATION_DATABASE_URL },
  });
  const owner = new pg.Client({ connectionString: TEST_MIGRATION_DATABASE_URL });
  await owner.connect();
  await owner.query(
    'TRUNCATE audit_logs, announcements, agenda_events, subjects, books, elections, files, majors, canteen_orders, notification_reads, attendance_revisions, attendance_marks, leave_requests, class_students, classes, academic_years, student_guardians, guardians, teachers, students, memberships, sessions, users, schools CASCADE',
  );
  await owner.end();
}
