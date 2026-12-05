'use client';

// Adding many students at once from a spreadsheet saved as CSV. The server saves all rows or none.
import { type ChangeEvent, useState } from 'react';
import { Panel } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '@/lib/api';
import { type StudentRow, studentRows } from '@/lib/csv';

const MAX_ROWS = 500;
const template = `data:text/csv;charset=utf-8,${encodeURIComponent('nis,nama,tanggal_lahir,kelas\n')}`;

export function StudentImport({ onImported }: { onImported: () => void }) {
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const field = event.target;
    const file = field.files?.[0];
    // Cleared so that choosing the same file again, after correcting it, is noticed.
    setRows([]);
    setProblems([]);
    setDone('');
    if (!file) return;
    try {
      if (file.size > 200_000) throw new Error('Berkas terlalu besar. Maksimal 500 siswa per impor.');
      const found = studentRows(await file.text());
      if (!found.length) throw new Error('Tidak ada baris siswa di berkas ini.');
      if (found.length > MAX_ROWS) throw new Error(`Berkas berisi ${found.length} baris. Maksimal ${MAX_ROWS} per impor.`);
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
      const { data } = await api<{ created: number }>('/students/import', { method: 'POST', body: { rows } });
      setDone(`${data.created} siswa ditambahkan.`);
      setRows([]);
      onImported();
    } catch (failure) {
      const details = failure instanceof ApiError ? failure.details : [];
      setProblems(details.length ? ['Tidak ada siswa yang disimpan. Perbaiki baris berikut:', ...details] : [(failure as Error).message]);
    }
    setBusy(false);
  }

  return (
    <Panel title="Impor siswa dari CSV">
      <div className="grid gap-3 text-sm">
        <p className="text-muted-foreground">
          Kolom: nis, nama, tanggal_lahir (opsional, 2010-12-31 atau 31/12/2010), kelas (opsional, nama kelas di tahun ajaran aktif).{' '}
          <a href={template} download="contoh-impor-siswa.csv" className="font-semibold text-primary hover:underline">Unduh contoh</a>
        </p>
        <input
          type="file"
          accept=".csv,text/csv"
          aria-label="Berkas CSV siswa"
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
        {done && <p role="status" className="font-semibold text-green-700">{done}</p>}
      </div>
    </Panel>
  );
}
