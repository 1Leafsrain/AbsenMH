import { Db } from './database/db.js';
import { seedPlatformAdmin, seedSchool } from './seed-data.js';

if (process.env.NODE_ENV === 'production') throw new Error('The seed is for local development only.');
const password = process.env.SEED_PASSWORD;
if (!password) throw new Error('SEED_PASSWORD is missing in backend/.env');

const db = new Db();
await seedPlatformAdmin(db, 'superadmin@contoh.test', password);
await seedSchool(db, {
  code: 'SCN',
  name: 'SMA Contoh Nusantara',
  domain: 'nusantara.test',
  password,
  students: ['Siswa Contoh Andi', 'Siswa Contoh Bunga', 'Siswa Contoh Citra', 'Siswa Contoh Dimas', 'Siswa Contoh Eka', 'Siswa Contoh Fajar'],
});
await seedSchool(db, {
  code: 'SCH',
  name: 'SMA Contoh Harapan',
  domain: 'harapan.test',
  password,
  students: ['Siswa Contoh Gita', 'Siswa Contoh Hadi', 'Siswa Contoh Intan', 'Siswa Contoh Joko'],
});
await db.onModuleDestroy();
console.log('Seed selesai. Kata sandi akun contoh: SEED_PASSWORD di backend/.env');
