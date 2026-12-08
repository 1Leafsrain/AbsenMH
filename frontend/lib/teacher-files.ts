// Excel files around teachers: the import template, reading it back, and the list of new accounts with their
// initial passwords.
import { parseCsv } from '@/lib/csv';
import { workbook } from '@/lib/xlsx';

export interface TeacherRow {
  employeeNumber: string;
  fullName: string;
  email?: string;
}

/** The most rows one file may hold; the server checks the same number. */
export const MAX_TEACHER_ROWS = 300;

/** The sheet the school fills in: one teacher per row. NIP stays text so Excel keeps all 18 digits. */
export function teacherTemplate() {
  return workbook([
    {
      name: 'Guru',
      header: true,
      textColumns: [0, 1, 2],
      widths: [24, 36, 32],
      rows: [['nip', 'nama', 'email']],
    },
    {
      name: 'Petunjuk',
      widths: [110],
      rows: [
        ['Cara mengisi'],
        ['1. Isi lembar "Guru", satu guru per baris, mulai baris ke-2. Jangan ubah nama kolom di baris pertama.'],
        ['2. nip wajib: NIP, NUPTK, atau nomor pegawai sekolah, maksimal 30 karakter, tidak boleh sama dengan guru yang sudah terdaftar.'],
        ['   Kolom nip sudah berformat Teks. Jangan ubah ke Angka: NIP 18 digit akan dibulatkan Excel dan rusak.'],
        ['3. nama wajib, boleh dengan gelar, misalnya Budi Santoso, S.Pd.'],
        ['4. email boleh kosong. Bila diisi, aplikasi membuat akun login guru dengan kata sandi awal acak.'],
        ['   Kata sandi awal hanya ditampilkan sekali setelah impor, dan bisa diunduh sebagai Excel untuk dibagikan ke masing-masing guru.'],
        ['5. Maksimal 300 guru per berkas. Simpan sebagai Excel Workbook (.xlsx), lalu impor di halaman Data Guru.'],
        ['6. Absensi guru tidak dicatat di aplikasi ini. Mata pelajaran, ekstrakurikuler, dan wali kelas diatur setelah guru terdaftar.'],
      ],
    },
  ]);
}

const columns: Record<keyof TeacherRow, string[]> = {
  employeeNumber: ['nip', 'nuptk', 'nomor pegawai', 'nomor_pegawai'],
  fullName: ['nama', 'nama lengkap', 'nama_lengkap'],
  email: ['email', 'e-mail'],
};

/** A number Excel stored as a float, such as 1.98001012005011E+17: its last digits are already lost. */
const mangled = (value: string) => /^\d+(\.\d+)?e\+?\d+$/i.test(value);

/** Teachers from a table whose first row names the columns, from a CSV file or an Excel sheet. */
export function teacherRowsOf(table: string[][]): TeacherRow[] {
  const [header = [], ...lines] = table;
  const names = header.map((name) => name.trim().toLowerCase());
  const at = Object.fromEntries(Object.entries(columns).map(([key, accepted]) => [key, names.findIndex((name) => accepted.includes(name))])) as Record<keyof TeacherRow, number>;
  if (at.employeeNumber < 0 || at.fullName < 0) throw new Error('Baris pertama harus memuat kolom "nip" dan "nama". Gunakan template guru.');
  const rows = lines
    .map((cells) => ({
      employeeNumber: (cells[at.employeeNumber] ?? '').trim(),
      fullName: (cells[at.fullName] ?? '').trim(),
      email: at.email >= 0 ? (cells[at.email] ?? '').trim() || undefined : undefined,
    }))
    .filter((row) => row.employeeNumber || row.fullName || row.email);
  const broken = rows.findIndex((row) => mangled(row.employeeNumber));
  if (broken >= 0) {
    throw new Error(
      `Baris ${broken + 1}: NIP "${rows[broken].employeeNumber}" tersimpan sebagai angka oleh Excel sehingga digit terakhirnya hilang. Ubah format kolom nip menjadi Teks, ketik ulang NIP-nya, lalu simpan.`,
    );
  }
  return rows;
}

export const teacherRows = (source: string) => teacherRowsOf(parseCsv(source));

export interface TeacherAccount {
  employeeNumber: string;
  fullName: string;
  email: string;
  initialPassword: string;
}

/** New accounts and their initial passwords, to hand to each teacher. */
export function teacherAccounts(accounts: TeacherAccount[]) {
  return workbook([
    {
      name: 'Akun Guru',
      header: true,
      textColumns: [0, 1, 2, 3],
      widths: [24, 36, 32, 20],
      rows: [['NIP', 'Nama', 'Email login', 'Kata sandi awal'], ...accounts.map((row) => [row.employeeNumber, row.fullName, row.email, row.initialPassword])],
    },
    {
      name: 'Petunjuk',
      widths: [110],
      rows: [
        ['Berkas ini berisi kata sandi. Bagikan ke masing-masing guru secara pribadi, lalu hapus berkasnya.'],
        ['Minta guru mengganti kata sandi setelah login pertama, di menu Pengaturan Akun.'],
      ],
    },
  ]);
}
