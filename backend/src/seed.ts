import { Db } from './database/db.js';
import { seedPlatformAdmin, seedSchool } from './seed-data.js';
import { seedReferenceModules } from './seed-modules.js';

if (process.env.NODE_ENV === 'production') throw new Error('The seed is for local development only.');
const password = process.env.SEED_PASSWORD;
if (!password) throw new Error('SEED_PASSWORD is missing in backend/.env');

/** The UI design reference names these accounts. Safe to run again. */
async function nameReferenceAccounts(db: Db) {
  const school = await db.global.school.findUniqueOrThrow({ where: { code: 'SKAS' } });
  const names = { admin: 'Administrator', guru: 'Ahmad Fauzi', siswa: 'Ahmad Fauzi' };
  for (const [account, fullName] of Object.entries(names)) {
    await db.global.user.update({ where: { email: `${account}@salafiyah.test` }, data: { fullName } });
  }
  await db.run({ schoolId: school.id }, async (tx) => {
    await tx.teacher.updateMany({ where: { schoolId: school.id, employeeNumber: 'G-001' }, data: { fullName: names.guru } });
    await tx.student.updateMany({
      where: { schoolId: school.id, studentNumber: { in: ['S-001', '123456'] } },
      data: { fullName: names.siswa, studentNumber: '123456' },
    });
  });
}

/** Synthetic announcements and agenda for the reference school, dated around today. Skipped once the school has any. */
async function seedReferenceBulletin(db: Db) {
  const school = await db.global.school.findUniqueOrThrow({ where: { code: 'SKAS' } });
  const schoolId = school.id;
  const date = (offset: number) => new Date(new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10));
  const long = (value: Date) => value.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);
  await db.run({ schoolId }, async (tx) => {
    if ((await tx.announcement.count({ where: { schoolId } })) === 0) {
      const announcements = [
        { title: 'Ujian Semester Ganjil', body: `Ujian Semester Ganjil akan dilaksanakan pada\n${long(date(9))} – ${long(date(13))}.`, important: true },
        { title: 'Upacara Peringatan Hari Guru', body: 'Mari ikuti upacara peringatan Hari Guru Nasional di lapangan SMK As-Salafiyah.' },
        { title: 'Rapat Guru', body: 'Rapat persiapan ujian di ruang rapat.', audience: 'TEACHER' as const },
        { title: 'Pengumuman Libur Semester', body: 'Jadwal libur semester ganjil dapat dilihat pada menu agenda.' },
        { title: 'Kebersihan Lingkungan Sekolah', body: 'Setiap kelas diharapkan menjaga kebersihan ruangan dan taman.' },
      ];
      for (const [index, item] of announcements.entries()) {
        await tx.announcement.create({ data: { ...item, schoolId, createdAt: hoursAgo(2 + index * 20) } });
      }
    }
    if ((await tx.agendaEvent.count({ where: { schoolId } })) === 0) {
      const events = [
        { title: 'Pembinaan Wali Kelas', category: 'MEETING' as const, audience: 'TEACHER' as const, offset: 0, startTime: '13:00', endTime: '14:00', location: 'Ruang Guru' },
        { title: 'Latihan Pramuka', category: 'ACTIVITY' as const, offset: 0, startTime: '14:00', endTime: '16:00', location: 'Lapangan' },
        { title: 'Rapat Orang Tua Wali', category: 'MEETING' as const, offset: 3, startTime: '08:00', endTime: '10:00', location: 'Aula Sekolah' },
        { title: 'Ujian Semester Ganjil', category: 'EXAM' as const, offset: 9, days: 5, startTime: '07:00', endTime: '12:00', location: 'Ruang Kelas' },
        { title: 'Pembagian Raport', category: 'ACTIVITY' as const, offset: 18, startTime: '07:00', endTime: '12:00', location: 'Kelas Masing-masing' },
        { title: 'Libur Semester Ganjil', category: 'HOLIDAY' as const, offset: 20, days: 14 },
      ];
      for (const { offset, days = 1, ...event } of events) {
        await tx.agendaEvent.create({ data: { ...event, schoolId, startDate: date(offset), endDate: date(offset + days - 1) } });
      }
    }
  });
}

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
await nameReferenceAccounts(db);
await seedReferenceBulletin(db);
await seedReferenceModules(db, 'salafiyah.test');
await db.onModuleDestroy();
console.log('Seed selesai. Kata sandi akun contoh: SEED_PASSWORD di backend/.env');
