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
  'announcement.create': 'Pengumuman diterbitkan',
  'announcement.update': 'Pengumuman diperbarui',
  'announcement.delete': 'Pengumuman dihapus',
  'agenda.create': 'Agenda ditambahkan',
  'agenda.update': 'Agenda diperbarui',
  'agenda.delete': 'Agenda dihapus',
  'auth.change_password': 'Kata sandi diganti',
  'exam.create': 'Ujian dijadwalkan',
  'exam.update': 'Ujian diperbarui',
  'exam.delete': 'Ujian dihapus',
  'exam.submit': 'Jawaban ujian dikumpulkan',
  'grade.write': 'Nilai siswa diisi',
  'extracurricular.join': 'Anggota ekstrakurikuler ditambahkan',
  'extracurricular.leave': 'Anggota ekstrakurikuler keluar',
  'election.candidate.add': 'Kandidat pemilihan ditambahkan',
  'election.candidate.remove': 'Kandidat pemilihan dihapus',
  'election.vote': 'Suara pemilihan masuk',
  'counseling.read': 'Pesan konseling dibuka',
  'counseling.create': 'Pesan konseling baru',
  'counseling.reply': 'Pesan konseling dibalas',
  'bill.create': 'Tagihan dibuat',
  'bill.pay': 'Tagihan ditandai lunas',
  'bill.unpay': 'Status lunas dibatalkan',
  'bill.delete': 'Tagihan dihapus',
  'applicant.accept': 'Pendaftar diterima sebagai siswa',
  'class.promote': 'Siswa naik kelas',
  'class.graduate': 'Siswa diluluskan',
  'settings.exam_card': 'Pengaturan kartu ujian diubah',
  'settings.grading': 'Aturan nilai diubah',
  'settings.admission': 'Pengaturan PPDB diubah',
  'settings.payment': 'Petunjuk pembayaran diubah',
  'file.upload': 'Berkas diunggah',
  'file.read': 'Bukti pembayaran dibuka',
  'class.update': 'Data kelas diubah',
  'class.delete': 'Kelas dihapus',
  'student.photo': 'Foto siswa diubah',
  'student.import': 'Siswa diimpor',
  'exam.collect': 'Jawaban ujian dikumpulkan paksa',
  'exam.essay_score': 'Esai dinilai',
  'report_card.read': 'Rapor dibuka',
  'report_card.note': 'Catatan rapor diisi',
  'submission.send': 'Tugas dikumpulkan',
  'submission.grade': 'Tugas dinilai',
  'loan.request': 'Pinjam buku diajukan',
  'loan.lend': 'Buku dipinjamkan',
  'loan.approve': 'Pinjam buku disetujui',
  'loan.reject': 'Pinjam buku ditolak',
  'loan.return': 'Buku dikembalikan',
  'loan.cancel': 'Pengajuan pinjam dibatalkan',
  'applicant.public_register': 'Pendaftaran PPDB online',
  'payment.confirm': 'Bukti pembayaran dikirim',
  'payment.approve': 'Bukti pembayaran diterima',
  'payment.reject': 'Bukti pembayaran ditolak',
  'canteen.order': 'Pesanan kantin dibuat',
  'canteen.ready': 'Pesanan kantin siap',
  'canteen.completed': 'Pesanan kantin selesai',
  'canteen.cancelled': 'Pesanan kantin dibatalkan',
};

// Plain school records share one pattern: "<resource>.create", ".update" or ".delete".
const records: Record<string, string> = {
  subjects: 'Mata pelajaran', lessons: 'Jadwal pelajaran', materials: 'Materi', questions: 'Soal', 'student-records': 'Catatan siswa',
  applicants: 'Pendaftar', 'archive-documents': 'Arsip', books: 'Buku', 'canteen-items': 'Menu kantin', achievements: 'Prestasi',
  'school-rules': 'Tata tertib', partnerships: 'Kerja sama', extracurriculars: 'Ekstrakurikuler', elections: 'Pemilihan', majors: 'Jurusan',
};
const verbs: Record<string, string> = { create: 'ditambahkan', update: 'diperbarui', delete: 'dihapus' };

export function auditLabel(action: string) {
  const [name, verb] = action.split('.');
  return labels[action] ?? (records[name] && verbs[verb] ? `${records[name]} ${verbs[verb]}` : action);
}
