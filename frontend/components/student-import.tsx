'use client';

// Adding many students at once from the Excel template (or a CSV file). The server saves all rows or none, and gives
// every new student a card number.
import { Download } from 'lucide-react';
import { type ChangeEvent, useState } from 'react';
import { Panel } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { api, ApiError, useApi } from '@/lib/api';
import { cardList, datedName, MAX_STUDENT_ROWS as MAX_ROWS, studentTemplate } from '@/lib/card-files';
import { type StudentRow, studentRows, studentRowsOf } from '@/lib/csv';
import type { SchoolClass } from '@/lib/types';
import { download, excelDate, readWorkbook } from '@/lib/xlsx';

const MAX_BYTES = 2_000_000;

interface Imported {
  created: number;
  cards: number;
  students: { studentNumber: string; fullName: string; className: string | null; cardNumber: string | null }[];
}

async function rowsOf(file: File): Promise<StudentRow[]> {
  if (/\.xlsx$/i.test(file.name)) {
    const sheet = await readWorkbook(file);
    return studentRowsOf(sheet.rows, (serial) => excelDate(serial, sheet.date1904));
  }
  if (/\.xls$/i.test(file.name)) throw new Error('Format .xls lama tidak didukung. Di Excel pilih Simpan Sebagai, lalu Excel Workbook (.xlsx).');
  return studentRows(await file.text());
}

export function StudentImport({ onImported }: { onImported: () => void }) {
  const classes = useApi<SchoolClass[]>('/classes');
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [done, setDone] = useState<Imported>();
  const [busy, setBusy] = useState(false);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const field = event.target;
    const file = field.files?.[0];
    // Cleared so that choosing the same file again, after correcting it, is noticed.
    setRows([]);
    setProblems([]);
    setDone(undefined);
    if (!file) return;
    try {
      if (file.size > MAX_BYTES) throw new Error('Berkas terlalu besar. Maksimal 500 siswa per impor.');
      const found = (await rowsOf(file)).filter((row) => row.studentNumber || row.fullName);
      if (!found.length) throw new Error('Tidak ada baris siswa di berkas ini.');
      if (found.length > MAX_ROWS) throw new Error(`Berkas berisi ${found.length} baris. Maksimal ${MAX_ROWS} per impor; bagi menjadi beberapa berkas.`);
      setRows(found);
    } catch (failure) {
      setProblems([(failure as Error).message]);
    }
    field.value = '';
  }

  async function send() {
    setBusy(true);
    setProblems([]);
    try {
      const { data } = await api<Imported>('/students/import', { method: 'POST', body: { rows } });
      setDone(data);
      setRows([]);
      onImported();
    } catch (failure) {
      const details = failure instanceof ApiError ? failure.details : [];
      setProblems(details.length ? ['Tidak ada siswa yang disimpan. Perbaiki baris berikut:', ...details] : [(failure as Error).message]);
    }
    setBusy(false);
  }

  function template() {
    const active = classes.data?.filter((row) => row.academicYear.isActive) ?? [];
    download(studentTemplate(active.map((row) => row.name)), 'template-impor-siswa.xlsx');
  }

  function newCards(result: Imported) {
    const lines = result.students
      .filter((student) => student.cardNumber)
      .map((student) => ({ number: student.studentNumber, fullName: student.fullName, holder: 'Siswa' as const, className: student.className, cardNumber: student.cardNumber!, status: 'Aktif' }));
    download(cardList(lines), datedName('kartu-siswa-baru'));
  }

  return (
    <Panel title="Impor siswa dari Excel">
      <div className="grid gap-3 text-sm">
        <p className="text-muted-foreground">
          Unduh template, isi satu siswa per baris (nis, nama, tanggal lahir, kelas), lalu pilih berkasnya di sini. Kelas dipilih dari daftar di sel kelas,
          sesuai kelas tahun ajaran aktif saat template diunduh. Tiap siswa baru langsung mendapat nomor kartu RFID. Berkas CSV dengan kolom yang sama juga
          diterima.
        </p>
        <Button type="button" variant="outline" className="w-fit" onClick={template} disabled={classes.loading}>
          <Download aria-hidden /> Unduh template Excel
        </Button>
        <input
          type="file"
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          aria-label="Berkas Excel atau CSV siswa"
          onChange={choose}
          className="file:mr-3 file:rounded-lg file:border file:border-input file:bg-card file:px-3 file:py-1 file:text-sm file:font-medium"
        />
        {rows.length > 0 && (
          <>
            <ul className="rounded-lg bg-muted/60 p-3">
              {rows.slice(0, 5).map((row, index) => (
                <li key={index}>{row.studentNumber} · {row.fullName}{row.className && ` · ${row.className}`}</li>
              ))}
              {rows.length > 5 && <li className="text-muted-foreground">dan {rows.length - 5} lainnya</li>}
            </ul>
            <Button type="button" className="w-fit" disabled={busy} onClick={send}>
              {busy ? 'Mengimpor...' : `Impor ${rows.length} siswa`}
            </Button>
          </>
        )}
        {problems.length > 0 && (
          <ul role="alert" className="max-h-60 overflow-y-auto text-destructive">
            {problems.map((problem, index) => <li key={index}>{problem}</li>)}
          </ul>
        )}
        {done && (
          <div role="status" className="grid gap-2">
            <p className="font-semibold text-green-700">
              {done.created} siswa ditambahkan dan {done.cards} nomor kartu dibuat.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {done.cards > 0 && (
                <Button type="button" size="sm" variant="outline" onClick={() => newCards(done)}>
                  <Download aria-hidden /> Unduh nomor kartu siswa baru
                </Button>
              )}
              <a href="/m/kartu-absensi" className="font-semibold text-primary underline underline-offset-2">Lihat di Kartu Absensi</a>
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}
