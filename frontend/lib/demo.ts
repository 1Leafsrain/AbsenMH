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
    attendance: [
      { label: 'Hadir', value: 22, color: '#16a34a' },
      { label: 'Izin', value: 1, color: '#1d6ff2' },
      { label: 'Sakit', value: 1, color: '#f59e0b' },
      { label: 'Alfa', value: 0, color: '#94a3b8' },
    ],
    /** Decoration for real announcements, which cannot carry a picture yet. */
    newsImages: [`${skas}/news.jpg`, `${skas}/info-1.jpg`, `${skas}/info-2.jpg`],
  },
  teacher: {
    motto: 'Bersama Membangun Pendidikan yang Lebih Baik',
    stats: {
      students: { value: '1.248', trend: '+2,5%', direction: 'up' },
      attendance: { value: '96%', trend: '+1,0%', direction: 'up' },
      classes: { value: '36', trend: '0,0%', direction: 'flat' },
    },
    attendanceByClass: [
      { label: 'X TKJ 1', value: 92 },
      { label: 'X RPL 1', value: 95 },
      { label: 'X DKV 1', value: 90 },
      { label: 'X MP 1', value: 97 },
    ],
    /** Decoration for real announcements, which cannot carry a picture yet. */
    newsImages: [`${skas}/info-1.jpg`, `${skas}/info-2.jpg`, `${skas}/info-3.jpg`],
    reminder: 'Lengkapi\nrekap absensi kelas hari ini ya!',
  },
};

export type Demo = typeof demo;

const enabled = process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_DEMO_DATA === '1';

export const demoFor = (schoolCode?: string): Demo | undefined => (enabled && schoolCode === 'SKAS' ? demo : undefined);
