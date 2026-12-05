/**
 * Sample content copied from the design reference, for features that do not
 * exist yet. It is shown only for the reference school, is labelled "Data
 * contoh" in the top bar, and is off in production builds unless
 * NEXT_PUBLIC_DEMO_DATA=1 is set. Replace each block when its feature is built.
 */
const skas = '/schools/skas';

const demo = {
  userSubtitle: { TEACHER: 'Guru Matematika' } as Record<string, string>,
  avatar: { TEACHER: `${skas}/avatar-teacher.jpg`, STUDENT: `${skas}/avatar-student.jpg` } as Record<string, string>,
  admin: {
    stats: {
      students: { value: '1.248', trend: '+2.5%', direction: 'up' },
      classes: { value: '36', trend: '+0.0%', direction: 'up' },
    },
    term: 'Semester Ganjil 2025/2026',
    chart: {
      labels: ['Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
      series: [
        { name: 'Siswa Aktif', color: '#1763e8', values: [780, 925, 1010, 1100, 1125, 1185] },
        { name: 'Siswa Baru', color: '#f59e0b', values: [215, 292, 300, 330, 345, 375] },
      ],
    },
    activities: [
      { text: 'Data siswa baru telah ditambahkan', time: 'Hari ini, 09:45 WIB', tag: 'Siswa', tone: 'blue' },
      { text: 'Jadwal rapat orang tua diperbarui', time: 'Hari ini, 08:30 WIB', tag: 'Agenda', tone: 'green' },
      { text: 'Pengumuman kegiatan sekolah', time: 'Kemarin, 16:20 WIB', tag: 'Pengumuman', tone: 'orange' },
      { text: 'Absensi kelas XII TKJ diisi', time: 'Kemarin, 14:10 WIB', tag: 'Absensi', tone: 'purple' },
    ],
    /** Decoration for the real latest achievement. */
    achievementImage: `${skas}/trophy.jpg`,
  },
  student: {
    stats: {
      students: { value: '1.248', trend: '+2,5%', direction: 'up' },
      classes: { value: '36', trend: '+0,0%', direction: 'up' },
    },
    photo: `${skas}/photo-student.jpg`,
    major: 'Teknik Komputer Jaringan',
    /** Decoration for real announcements, which cannot carry a picture yet. */
    newsImages: [`${skas}/news.jpg`, `${skas}/info-1.jpg`, `${skas}/info-2.jpg`],
  },
  teacher: {
    motto: 'Bersama Membangun Pendidikan yang Lebih Baik',
    stats: {
      students: { value: '1.248', trend: '+2,5%', direction: 'up' },
      classes: { value: '36', trend: '0,0%', direction: 'flat' },
    },
    /** Decoration for real announcements, which cannot carry a picture yet. */
    newsImages: [`${skas}/info-1.jpg`, `${skas}/info-2.jpg`, `${skas}/info-3.jpg`],
  },
};

export type Demo = typeof demo;

const enabled = process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_DEMO_DATA === '1';

export const demoFor = (schoolCode?: string): Demo | undefined => (enabled && schoolCode === 'SKAS' ? demo : undefined);
