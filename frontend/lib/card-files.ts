// Excel files around student cards: the import template and the list of card numbers to print or write onto cards.
import { workbook } from '@/lib/xlsx';

export interface CardLine {
  number: string;
  fullName: string;
  holder: 'Siswa' | 'Guru';
  className: string | null;
  cardNumber: string;
  status: string;
}

/** The most students one import file may hold; the server checks the same number. */
export const MAX_STUDENT_ROWS = 500;

/**
 * The sheet the school fills in: one student per row. NIS and dates stay text so Excel keeps them as typed, and the
 * class column is a drop-down of the "Daftar Kelas" sheet, so a class name cannot be mistyped.
 */
export function studentTemplate(classNames: string[]) {
  return workbook([
    {
      name: 'Siswa',
      header: true,
      textColumns: [0, 2, 3],
      widths: [16, 36, 16, 20],
      rows: [['nis', 'nama', 'tanggal_lahir', 'kelas']],
      dropdowns: [
        {
          column: 3,
          lastRow: MAX_STUDENT_ROWS + 1,
          sheet: 'Daftar Kelas',
          count: classNames.length,
          prompt: 'Pilih kelas dari daftar (klik panah di sebelah kanan sel), atau kosongkan.',
          error: 'Kelas ini tidak ada di lembar "Daftar Kelas". Pilih dari daftar lewat panah di sebelah kanan sel, atau kosongkan.',
        },
      ],
    },
    {
      name: 'Petunjuk',
      widths: [110],
      rows: [
        ['Cara mengisi'],
        ['1. Isi lembar "Siswa", satu siswa per baris, mulai baris ke-2. Jangan ubah nama kolom di baris pertama.'],
        ['2. nis wajib dan tidak boleh sama dengan siswa yang sudah terdaftar. nama wajib.'],
        ['3. tanggal_lahir boleh kosong; tulis 31/12/2010 atau 2010-12-31.'],
        ['4. kelas boleh kosong. Bila diisi, pilih dari daftar: klik sel kelas, lalu panah di sebelah kanannya. Pilihannya diambil dari lembar "Daftar Kelas"'],
        ['   (kelas tahun ajaran aktif saat template diunduh). Jangan ubah lembar itu; bila ada kelas baru, unduh ulang template.'],
        ['   Data yang ditempel (paste) dari berkas lain tidak dicek oleh daftar ini, tetapi tetap diperiksa aplikasi saat impor.'],
        [`5. Maksimal ${MAX_STUDENT_ROWS} siswa per berkas. Simpan sebagai Excel Workbook (.xlsx), lalu impor di halaman Data Siswa.`],
        ['6. Nomor kartu RFID dibuat otomatis oleh aplikasi untuk tiap siswa baru; tidak perlu diisi di sini.'],
      ],
    },
    {
      name: 'Daftar Kelas',
      header: true,
      textColumns: [0],
      widths: [24],
      rows: [['kelas'], ...classNames.map((name) => [name])],
    },
  ]);
}

/** Card numbers with their holders, for the card printer or the person writing the cards. */
export function cardList(lines: CardLine[]) {
  return workbook([
    {
      name: 'Kartu',
      header: true,
      textColumns: [0, 4],
      widths: [16, 36, 10, 16, 16, 12],
      rows: [
        ['NIS/NIP', 'Nama', 'Pemilik', 'Kelas', 'Nomor kartu', 'Status'],
        ...lines.map((line) => [line.number, line.fullName, line.holder, line.className ?? '', line.cardNumber, line.status]),
      ],
    },
  ]);
}

/** File names carry the date, so downloads from different days do not overwrite each other. */
export const datedName = (prefix: string) => `${prefix}-${new Date().toISOString().slice(0, 10)}.xlsx`;
