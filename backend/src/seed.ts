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
// School used by the UI design reference. Students are synthetic.
await seedSchool(db, {
  code: 'SKAS',
  name: 'SMK As-Salafiyah Cirebon',
  domain: 'salafiyah.test',
  password,
  motto: 'Taat, Tangguh, Tepat Waktu, Tepat Janji, Teliti, Tenang, dan Tekun Belajar',
  classNames: ['X TKJ 1', 'X RPL 1'],
  students: ['Siswa Contoh Kiki', 'Siswa Contoh Lina', 'Siswa Contoh Mira', 'Siswa Contoh Nanda', 'Siswa Contoh Oki', 'Siswa Contoh Putri'],
});
await db.onModuleDestroy();
console.log('Seed selesai. Kata sandi akun contoh: SEED_PASSWORD di backend/.env');
