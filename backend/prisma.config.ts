import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// The CLI (migrations) uses the owner role. The application uses DATABASE_URL (runtime role).
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.MIGRATION_DATABASE_URL ?? '' },
});
