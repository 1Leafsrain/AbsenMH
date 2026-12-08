// Local development only: sets the password of the synthetic accounts (e-mail ending in .test) in the local
// database to SEED_PASSWORD from backend/.env, for instance after restoring a dump made with another password.
// Their open sessions are ended. The password is never printed.
//
//   pnpm db:reset-passwords                      every .test account
//   pnpm db:reset-passwords admin@contoh.test    only the accounts named
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { hashPassword } from '../backend/src/auth/password.ts';

const backend = fileURLToPath(new URL('../backend/', import.meta.url));
process.loadEnvFile(`${backend}.env`);
const { Client } = createRequire(`${backend}package.json`)('pg');

const password = process.env.SEED_PASSWORD;
const url = process.env.DATABASE_URL;
if (!password || password.length < 12) throw new Error('SEED_PASSWORD in backend/.env is missing or shorter than 12 characters.');
if (!url) throw new Error('DATABASE_URL is missing in backend/.env.');
if (process.env.NODE_ENV === 'production') throw new Error('Refusing to run with NODE_ENV=production.');
const host = new URL(url).hostname;
if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) throw new Error(`Refusing to run against ${host}: this script is for a local database only.`);

const named = process.argv.slice(2).map((email) => email.trim().toLowerCase());
const outside = named.filter((email) => !email.endsWith('.test'));
if (outside.length) throw new Error(`Only synthetic .test accounts can be changed: ${outside.join(', ')}`);

const client = new Client({ connectionString: url });
await client.connect();
try {
  const { rows } = await client.query(
    named.length
      ? `SELECT id, email FROM users WHERE email LIKE '%.test' AND lower(email) = ANY($1) ORDER BY email`
      : `SELECT id, email FROM users WHERE email LIKE '%.test' ORDER BY email`,
    named.length ? [named] : [],
  );
  const missing = named.filter((email) => !rows.some((row) => row.email.toLowerCase() === email));
  if (missing.length) console.warn(`Not found: ${missing.join(', ')}`);
  if (!rows.length) throw new Error('No .test account found in the local database.');

  await client.query('BEGIN');
  for (const row of rows) {
    // A fresh salt for every account, as the application does.
    await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [await hashPassword(password), row.id]);
    await client.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [row.id]);
  }
  await client.query('COMMIT');
  console.log(`Password set to SEED_PASSWORD (backend/.env) for ${rows.length} account(s):`);
  for (const row of rows) console.log(`  ${row.email}`);
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  throw error;
} finally {
  await client.end();
}
