// The pages for plain school records, by address (/m/<slug>). The API enforces every permission.
import { AdmissionSettings, Assignment, BookLending, CanteenOrderForm } from '@/components/module-extras';
import { AcceptApplicant, Ballot, Membership } from '@/components/resource-extras';
import type { FieldDef, ResourceDef } from '@/components/resource-page';
import { formatDate } from '@/components/bulletin';
import { ADMIN, clock, EVERYONE, rupiah, STAFF, weekdays } from './school';
import type { Role } from './types';

const applicantStatus: Record<string, string> = { REGISTERED: 'Terdaftar', VERIFIED: 'Terverifikasi', REJECTED: 'Ditolak', ACCEPTED: 'Diterima' };
const materialKind: Record<string, string> = { MATERIAL: 'Materi', ASSIGNMENT: 'Tugas', MODULE: 'Modul' };
const recordKind: Record<string, string> = { ACADEMIC: 'Akademik', NON_ACADEMIC: 'Non-akademik' };
const electionKind: Record<string, string> = { CHAIR: 'Ketua', FAVORITE_TEACHER: 'Guru favorit' };
const choices = (labels: Record<string, string>) => Object.entries(labels);

const title: FieldDef = { name: 'title', label: 'Judul', required: true, max: 150 };
const description: FieldDef = { name: 'description', label: 'Keterangan', type: 'textarea', max: 2000 };
const linkField: FieldDef = { name: 'linkUrl', label: 'Tautan (https://...)', type: 'url', max: 500 };
const fileField: FieldDef = { name: 'fileId', label: 'Berkas lampiran', type: 'file' };
const subject: FieldDef = { name: 'subjectId', label: 'Mata pelajaran', from: 'subjects', required: true };
const schoolClass: FieldDef = { name: 'classId', label: 'Kelas', from: 'classes', required: true };
const dateField = (name: string, label: string, required = true): FieldDef => ({ name, label, type: 'date', required });
const grade: FieldDef = { name: 'gradeLevel', label: 'Tingkat kelas', type: 'number', parse: 'number', max: 12 };

const books = (name: string, level?: number): ResourceDef => ({
  title: name,
  description: `${level ? `Buku untuk kelas ${level}` : 'Buku sekolah'}: unggah berkas, tautan, atau buku cetak yang bisa dipinjam.`,
  endpoint: '/books',
  query: level ? { gradeLevel: String(level) } : undefined,
  fixed: level ? { gradeLevel: level } : undefined,
  view: EVERYONE,
  write: ADMIN,
  noun: 'buku',
  fields: [
    title, { name: 'author', label: 'Penulis', max: 120 }, ...(level ? [] : [grade]),
    { name: 'copies', label: 'Eksemplar cetak yang bisa dipinjam', type: 'number', parse: 'number', max: 1000 },
    linkField, fileField, { ...description, max: 1000 },
  ],
  heading: (row) => row.title,
  badges: (row) => [row.gradeLevel ? `Kelas ${row.gradeLevel}` : 'Semua kelas', row.copies > 0 && `Tersedia ${row.available} dari ${row.copies}`],
  meta: (row) => [row.author],
  body: (row) => row.description,
  extra: (row, context) => <BookLending row={row} context={context} />,
});

const materialPage = (module: boolean): ResourceDef => ({
  title: module ? 'Modul Mengajar' : 'Materi & Tugas',
  description: module ? 'Modul yang dibagikan antarguru.' : 'Materi dan tugas per kelas. Siswa mengumpulkan tugas di halaman ini.',
  endpoint: '/materials',
  query: { group: module ? 'module' : 'class' },
  fixed: module ? { kind: 'MODULE' } : undefined,
  view: module ? STAFF : EVERYONE,
  write: STAFF,
  noun: module ? 'modul' : 'materi atau tugas',
  fields: [
    ...(module ? [] : [{ name: 'kind', label: 'Jenis', type: 'select', required: true, options: [['MATERIAL', 'Materi'], ['ASSIGNMENT', 'Tugas']] } as FieldDef]),
    title,
    subject,
    ...(module ? [] : [schoolClass, dateField('dueDate', 'Batas pengumpulan (tugas)', false)]),
    linkField,
    fileField,
    { ...description, max: 4000 },
  ],
  heading: (row) => row.title,
  badges: (row) => [materialKind[row.kind], row.schoolClass?.name],
  meta: (row) => [row.subject.name, row.dueDate && `Dikumpulkan paling lambat ${formatDate(row.dueDate)}`],
  body: (row) => row.description,
  canEdit: (row) => row.manages,
  extra: module ? undefined : (row, context) => (row.kind === 'ASSIGNMENT' ? <Assignment row={row} context={context} /> : null),
});

export const resourcePages: Record<string, ResourceDef> = {
  'mata-pelajaran': {
    title: 'Mata Pelajaran', description: 'Daftar mata pelajaran sekolah.', endpoint: '/subjects', view: EVERYONE, write: ADMIN, noun: 'mata pelajaran',
    fields: [{ name: 'code', label: 'Kode', required: true, max: 20 }, { name: 'name', label: 'Nama', required: true, max: 80 }],
    heading: (row) => row.name, badges: (row) => [row.code],
  },
  jadwal: {
    title: 'Jadwal Pelajaran', description: 'Jadwal mingguan. Guru melihat jadwal mengajarnya; siswa dan orang tua melihat jadwal kelas.', endpoint: '/lessons',
    view: EVERYONE, write: ADMIN, noun: 'jadwal',
    fields: [
      schoolClass, subject, { name: 'teacherId', label: 'Guru', from: 'teachers', required: true },
      { name: 'weekday', label: 'Hari', type: 'select', parse: 'number', required: true, options: weekdays.map((name, index) => [String(index + 1), name] as const) },
      { name: 'startTime', label: 'Jam mulai', type: 'time', required: true }, { name: 'endTime', label: 'Jam selesai', type: 'time', required: true },
      { name: 'room', label: 'Ruang', max: 40 },
    ],
    heading: (row) => `${row.subject.name} – ${row.schoolClass.name}`,
    badges: (row) => [weekdays[row.weekday - 1]],
    meta: (row) => [clock(row.startTime, row.endTime), row.teacher.fullName, row.room],
  },
  materi: materialPage(false),
  'modul-mengajar': materialPage(true),
  jurusan: {
    title: 'Jurusan', description: 'Program keahlian. Jurusan siswa mengikuti kelasnya; pilih jurusan pada data kelas.', endpoint: '/majors',
    view: EVERYONE, write: ADMIN, noun: 'jurusan',
    fields: [{ name: 'code', label: 'Kode', required: true, max: 20 }, { name: 'name', label: 'Nama jurusan', required: true, max: 100 }],
    heading: (row) => row.name, badges: (row) => [row.code],
  },
  'bank-soal': {
    title: 'Bank Soal', description: 'Soal pilihan ganda dan esai. Untuk esai, kosongkan pilihan dan jawaban benar.', endpoint: '/questions',
    view: STAFF, write: STAFF, noun: 'soal',
    fields: [
      subject, { ...grade, required: true },
      { name: 'kind', label: 'Jenis soal', type: 'select', required: true, options: [['CHOICE', 'Pilihan ganda'], ['ESSAY', 'Esai']] },
      { name: 'prompt', label: 'Pertanyaan', type: 'textarea', required: true, max: 2000 },
      ...['A', 'B', 'C', 'D'].map((key): FieldDef => ({ name: `option${key}`, label: `Pilihan ${key} (pilihan ganda)`, max: 300 })),
      { name: 'answer', label: 'Jawaban benar (pilihan ganda)', type: 'select', options: ['A', 'B', 'C', 'D'].map((key) => [key, key] as const) },
    ],
    heading: (row) => row.prompt,
    badges: (row) => [row.subject.name, `Kelas ${row.gradeLevel}`, row.kind === 'ESSAY' && 'Esai'],
    body: (row) => (row.kind === 'ESSAY' ? null : `A. ${row.optionA}\nB. ${row.optionB}\nC. ${row.optionC}\nD. ${row.optionD}\nJawaban: ${row.answer}`),
  },
  'data-siswa': {
    title: 'Data Akademik & Non Akademik', description: 'Catatan per siswa. Guru melihat kelas perwaliannya; siswa dan orang tua melihat miliknya.', endpoint: '/student-records',
    view: EVERYONE, write: ADMIN, noun: 'catatan',
    fields: [
      { name: 'studentId', label: 'Siswa', from: 'students', required: true },
      { name: 'kind', label: 'Jenis', type: 'select', required: true, options: choices(recordKind) },
      title, dateField('date', 'Tanggal'), description,
    ],
    heading: (row) => row.title, badges: (row) => [recordKind[row.kind]],
    meta: (row) => [row.student.fullName, row.student.studentNumber, formatDate(row.date)], body: (row) => row.description,
  },
  ppdb: {
    title: 'PPDB', description: 'Pendaftar siswa baru, dari formulir publik atau diisi petugas.', endpoint: '/applicants',
    view: ADMIN, write: ADMIN, noun: 'pendaftar',
    header: () => <AdmissionSettings />,
    fields: [
      { name: 'fullName', label: 'Nama lengkap', required: true, max: 150 }, dateField('birthDate', 'Tanggal lahir', false),
      { name: 'previousSchool', label: 'Asal sekolah', max: 150 }, { name: 'parentName', label: 'Nama orang tua / wali', max: 150 },
      { name: 'parentPhone', label: 'Telepon orang tua / wali', max: 20 },
      { name: 'status', label: 'Status', type: 'select', required: true, options: [['REGISTERED', 'Terdaftar'], ['VERIFIED', 'Terverifikasi'], ['REJECTED', 'Ditolak']] },
      { name: 'note', label: 'Catatan', type: 'textarea', max: 1000 },
    ],
    heading: (row) => row.fullName, badges: (row) => [applicantStatus[row.status], row.registrationCode && 'Daftar online'],
    meta: (row) => [row.registrationCode, row.birthDate && `Lahir ${formatDate(row.birthDate)}`, row.previousSchool, row.parentName, row.parentPhone],
    body: (row) => row.note,
    canEdit: (row) => row.status !== 'ACCEPTED',
    extra: (row, context) => <AcceptApplicant row={row} context={context} />,
  },
  arsip: {
    title: 'Arsip Sekolah', description: 'Dokumen sekolah, sebagai berkas unggahan atau tautan. Hanya Admin Sekolah.', endpoint: '/archive-documents',
    view: ADMIN, write: ADMIN, noun: 'arsip',
    fields: [title, { name: 'category', label: 'Kategori', required: true, max: 60 }, dateField('date', 'Tanggal'), linkField, fileField, { ...description, max: 1000 }],
    heading: (row) => row.title, badges: (row) => [row.category], meta: (row) => [formatDate(row.date)], body: (row) => row.description,
  },
  'e-perpus': books('E-Perpustakaan'),
  'ebook-10': books('E-Book Kelas 1', 10),
  'ebook-11': books('E-Book Kelas 2', 11),
  'ebook-12': books('E-Book Kelas 3', 12),
  'e-kantin': {
    title: 'E-Kantin', description: 'Menu kantin. Siswa dan guru dapat memesan; pembayaran tunai saat pesanan diambil.', endpoint: '/canteen-items',
    view: EVERYONE, write: ADMIN, noun: 'menu',
    header: (context) => <CanteenOrderForm role={context.role} />,
    fields: [
      { name: 'name', label: 'Nama menu', required: true, max: 100 }, { name: 'price', label: 'Harga (rupiah)', type: 'number', parse: 'number', required: true },
      { name: 'available', label: 'Tersedia', type: 'select', parse: 'boolean', required: true, options: [['yes', 'Ya'], ['no', 'Habis']] },
      { name: 'stock', label: 'Stok porsi (kosongkan jika tanpa batas)', type: 'number', parse: 'number' },
      { ...description, max: 500 },
    ],
    heading: (row) => row.name,
    badges: (row) => [row.available && row.stock !== 0 ? 'Tersedia' : 'Habis'],
    meta: (row) => [rupiah(row.price), row.stock !== null && row.stock !== undefined && `Sisa ${row.stock} porsi`],
    body: (row) => row.description,
  },
  prestasi: {
    title: 'Prestasi', description: 'Prestasi siswa dan sekolah.', endpoint: '/achievements', view: EVERYONE, write: ADMIN, noun: 'prestasi',
    fields: [
      { ...title, max: 200 }, { name: 'holder', label: 'Diraih oleh', required: true, max: 150 }, { name: 'level', label: 'Tingkat lomba', max: 60 },
      dateField('date', 'Tanggal'), { name: 'studentId', label: 'Tautkan ke siswa (opsional)', from: 'students' }, description,
    ],
    heading: (row) => row.title, badges: (row) => [row.level], meta: (row) => [row.holder, formatDate(row.date)], body: (row) => row.description,
  },
  'tata-tertib': {
    title: 'Tata Tertib', description: 'Peraturan sekolah.', endpoint: '/school-rules', view: EVERYONE, write: ADMIN, noun: 'aturan',
    fields: [{ name: 'position', label: 'Nomor urut', type: 'number', parse: 'number', required: true, max: 999 }, title, { name: 'body', label: 'Isi', type: 'textarea', required: true, max: 4000 }],
    heading: (row) => `${row.position}. ${row.title}`, body: (row) => row.body,
  },
  'kerja-sama': {
    title: 'Kerja Sama Sekolah', description: 'Mitra dan masa kerja sama.', endpoint: '/partnerships', view: STAFF, write: ADMIN, noun: 'kerja sama',
    fields: [
      { name: 'partnerName', label: 'Nama mitra', required: true, max: 150 }, { name: 'kind', label: 'Bentuk kerja sama', max: 80 },
      dateField('startDate', 'Mulai'), dateField('endDate', 'Selesai', false), linkField, description,
    ],
    heading: (row) => row.partnerName, badges: (row) => [row.kind],
    meta: (row) => [`${formatDate(row.startDate)} – ${row.endDate ? formatDate(row.endDate) : 'sekarang'}`], body: (row) => row.description,
  },
  ekskul: {
    title: 'Ekstrakurikuler', description: 'Kegiatan ekstrakurikuler dan anggotanya.', endpoint: '/extracurriculars', view: EVERYONE, write: ADMIN, noun: 'ekstrakurikuler',
    fields: [
      { name: 'name', label: 'Nama kegiatan', required: true, max: 100 }, { name: 'schedule', label: 'Jadwal latihan', max: 120 },
      { name: 'coach', label: 'Pembina', max: 120 }, { ...description, max: 1000 },
    ],
    heading: (row) => row.name, badges: (row) => [row.joined && 'Diikuti'], meta: (row) => [row.schedule, row.coach], body: (row) => row.description,
    extra: (row, context) => <Membership row={row} context={context} />,
  },
  pemilihan: {
    title: 'Pemilihan Digital', description: 'Pemilihan ketua dan guru favorit. Satu suara per akun; hasil terlihat setelah pemilihan ditutup.', endpoint: '/elections',
    view: ['SCHOOL_ADMIN', 'TEACHER', 'STUDENT'] as Role[], write: ADMIN, noun: 'pemilihan',
    fields: [title, { name: 'kind', label: 'Jenis', type: 'select', required: true, options: choices(electionKind) }, dateField('startDate', 'Dibuka'), dateField('endDate', 'Ditutup')],
    heading: (row) => row.title, badges: (row) => [electionKind[row.kind], row.open ? 'Dibuka' : 'Tidak dibuka'],
    meta: (row) => [`${formatDate(row.startDate)} – ${formatDate(row.endDate)}`],
    extra: (row, context) => <Ballot row={row} context={context} />,
  },
};
