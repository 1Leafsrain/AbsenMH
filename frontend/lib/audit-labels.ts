export interface AuditRow {
  id: string;
  action: string;
  result: string;
  createdAt: string;
}

const labels: Record<string, string> = {
  'auth.login': 'Pengguna masuk',
  'auth.logout': 'Pengguna keluar',
  'auth.switch_school': 'Pengguna berganti sekolah',
  'school.create': 'Sekolah didaftarkan',
  'school.update': 'Status sekolah diubah',
  'school.profile.update': 'Profil sekolah diperbarui',
  'student.create': 'Data siswa baru ditambahkan',
  'student.update': 'Data siswa diperbarui',
  'student.guardian.add': 'Wali siswa ditambahkan',
  'class.create': 'Kelas baru dibuat',
  'class.enrol': 'Siswa ditempatkan di kelas',
  'academic_year.create': 'Tahun ajaran ditambahkan',
  'teacher.create': 'Guru baru ditambahkan',
};

export const auditLabel = (action: string) => labels[action] ?? action;
