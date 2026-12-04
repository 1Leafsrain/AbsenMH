import { config } from 'dotenv';

export function loadTestEnv() {
  config({ quiet: true });
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  process.env.WEB_ORIGIN = 'http://localhost:3000';
  process.env.LOGIN_LIMIT = '8';
}

loadTestEnv();
