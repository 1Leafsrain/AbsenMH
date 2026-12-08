'use client';

// Adding many teachers at once from the Excel template (or a CSV file). The server saves all rows or none; rows with
// an e-mail get an account whose initial password is shown here once.
import { Download } from 'lucide-react';
import { type ChangeEvent, useState } from 'react';
import { Panel } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '@/lib/api';
import { datedName } from '@/lib/card-files';
import { MAX_TEACHER_ROWS, type TeacherAccount, teacherAccounts, type TeacherRow, teacherRows, teacherRowsOf, teacherTemplate } from '@/lib/teacher-files';
import { download, readWorkbook } from '@/lib/xlsx';

const MAX_BYTES = 2_000_000;

interface Imported {
  created: number;
  accounts: number;
  teachers: { employeeNumber: string; fullName: string; email: string | null; initialPassword: string | null }[];
}

async function rowsOf(file: File): Promise<TeacherRow[]> {
  if (/\.xlsx$/i.test(file.name)) return teacherRowsOf((await readWorkbook(file)).rows);
  if (/\.xls$/i.test(file.name)) throw new Error('Format .xls lama tidak didukung. Di Excel pilih Simpan Sebagai, lalu Excel Workbook (.xlsx).');
  return teacherRows(await file.text());
}

export function TeacherImport({ onImported }: { onImported: () => void }) {
  const [rows, setRows] = useState<TeacherRow[]>([]);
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
      if (file.size > MAX_BYTES) throw new Error(`Berkas terlalu besar. Maksimal ${MAX_TEACHER_ROWS} guru per impor.`);
      const found = await rowsOf(file);
      if (!found.length) throw new Error('Tidak ada baris guru di berkas ini.');
      if (found.length > MAX_TEACHER_ROWS) throw new Error(`Berkas berisi ${found.length} baris. Maksimal ${MAX_TEACHER_ROWS} per impor; bagi menjadi beberapa berkas.`);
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
      const { data } = await api<Imported>('/teachers/import', { method: 'POST', body: { rows } });
      setDone(data);
      setRows([]);
      onImported();
    } catch (failure) {
      const details = failure instanceof ApiError ? failure.details : [];
      setProblems(details.length ? ['Tidak ada guru yang disimpan. Perbaiki baris berikut:', ...details] : [(failure as Error).message]);
    }
    setBusy(false);
  }

  const accounts = (done?.teachers.filter((row) => row.email && row.initialPassword) ?? []) as TeacherAccount[];

  return (
    <Panel title="Impor guru dari Excel">
      <div className="grid gap-3 text-sm">
        <p className="text-muted-foreground">
          Unduh template, isi satu guru per baris (nip, nama, email), lalu pilih berkasnya di sini. Guru yang diberi email langsung mendapat akun login dengan kata
          sandi awal. Berkas CSV dengan kolom yang sama juga diterima.
        </p>
        <Button type="button" variant="outline" className="w-fit" onClick={() => download(teacherTemplate(), 'template-impor-guru.xlsx')}>
          <Download aria-hidden /> Unduh template Excel
        </Button>
        <input
          type="file"
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          aria-label="Berkas Excel atau CSV guru"
          onChange={choose}
          className="file:mr-3 file:rounded-lg file:border file:border-input file:bg-card file:px-3 file:py-1 file:text-sm file:font-medium"
        />
        {rows.length > 0 && (
          <>
            <ul className="rounded-lg bg-muted/60 p-3">
              {rows.slice(0, 5).map((row, index) => (
                <li key={index}>
                  {row.employeeNumber} · {row.fullName}
                  {row.email && ` · ${row.email}`}
                </li>
              ))}
              {rows.length > 5 && <li className="text-muted-foreground">dan {rows.length - 5} lainnya</li>}
            </ul>
            <Button type="button" className="w-fit" disabled={busy} onClick={send}>
              {busy ? 'Mengimpor...' : `Impor ${rows.length} guru`}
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
              {done.created} guru ditambahkan{done.accounts ? `, ${done.accounts} di antaranya dengan akun login` : ''}.
            </p>
            {accounts.length > 0 && (
              <div className="grid gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950">
                <p>
                  <span className="font-semibold">Unduh kata sandi awal sekarang.</span> Kata sandi hanya ditampilkan sekali dan tidak bisa dilihat lagi. Bagikan ke
                  masing-masing guru secara pribadi, lalu hapus berkasnya. Guru sebaiknya menggantinya di Pengaturan Akun setelah login pertama.
                </p>
                <Button type="button" size="sm" className="w-fit" onClick={() => download(teacherAccounts(accounts), datedName('akun-guru-baru'))}>
                  <Download aria-hidden /> Unduh akun guru baru ({accounts.length})
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}
