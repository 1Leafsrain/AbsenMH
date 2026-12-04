// Creates local .env files with random development secrets. Never overwrites existing files.
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const infraEnv = join(root, 'infrastructure', '.env');
const backendEnv = join(root, 'backend', '.env');

if (existsSync(infraEnv) || existsSync(backendEnv)) {
  console.log('.env files already exist; nothing changed.');
  process.exit(0);
}

const secret = () => randomBytes(18).toString('hex');
const superPassword = secret();
const ownerPassword = secret();
const appPassword = secret();
const seedPassword = `Dev-${randomBytes(9).toString('base64url')}`;
const port = 5433;
const url = (user, password, db) => `postgresql://${user}:${password}@localhost:${port}/${db}`;

writeFileSync(
  infraEnv,
  [
    `POSTGRES_PASSWORD=${superPassword}`,
    `DB_OWNER_PASSWORD=${ownerPassword}`,
    `DB_APP_PASSWORD=${appPassword}`,
    `DB_PORT=${port}`,
    '',
  ].join('\n'),
);

writeFileSync(
  backendEnv,
  [
    `DATABASE_URL=${url('school_app', appPassword, 'school')}`,
    `MIGRATION_DATABASE_URL=${url('school_owner', ownerPassword, 'school')}`,
    `TEST_DATABASE_URL=${url('school_app', appPassword, 'school_test')}`,
    `TEST_MIGRATION_DATABASE_URL=${url('school_owner', ownerPassword, 'school_test')}`,
    'PORT=3001',
    'WEB_ORIGIN=http://localhost:3000',
    '# Password for all synthetic seed accounts (local development only)',
    `SEED_PASSWORD=${seedPassword}`,
    '',
  ].join('\n'),
);

console.log('Created infrastructure/.env and backend/.env (both ignored by Git).');
