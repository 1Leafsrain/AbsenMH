'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { PageTitle, Panel, Status } from '@/components/ui-kit';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, useApi } from '@/lib/api';
import type { SchoolClass, Teacher } from '@/lib/types';

export default function Homerooms() {
  const admin = useSession().me.membership?.role === 'SCHOOL_ADMIN';
  if (!admin) return <Status error="Halaman ini hanya untuk admin sekolah." />;
  return <HomeroomTable />;
}

function HomeroomTable() {
  const classes = useApi<SchoolClass[]>('/classes');
  const teachers = useApi<Teacher[]>('/teachers');
  const [allYears, setAllYears] = useState(false);
  // Saved rows, so the table shows the new teacher before the list is fetched again.
  const [saved, setSaved] = useState<Record<string, SchoolClass>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; failed?: boolean }>();

  const rows = (classes.data ?? [])
    .map((row) => saved[row.id] ?? row)
    .filter((row) => allYears || row.academicYear.isActive)
    .sort((a, b) => a.gradeLevel - b.gradeLevel || a.name.localeCompare(b.name, 'id'));
  // Which active-year classes each teacher already looks after, to show next to their name.
  const keeps = new Map<string, string[]>();
  for (const row of (classes.data ?? []).map((row) => saved[row.id] ?? row)) {
    if (row.academicYear.isActive && row.homeroomTeacher) keeps.set(row.homeroomTeacher.id, [...(keeps.get(row.homeroomTeacher.id) ?? []), row.name]);
  }
  const teacherList = teachers.data ?? [];
  const without = rows.filter((row) => row.academicYear.isActive && !row.homeroomTeacher).length;

  async function assign(row: SchoolClass, teacherId: string) {
    setBusy(row.id);
    setMessage(undefined);
    try {
      const { data } = await api<SchoolClass>(`/classes/${row.id}/homeroom`, { method: 'PUT', body: { teacherId: teacherId || null } });
      setSaved((before) => ({ ...before, [row.id]: data }));
      setMessage({ text: data.homeroomTeacher ? `${data.homeroomTeacher.fullName} kini wali kelas ${data.name}.` : `Kelas ${data.name} kini tanpa wali kelas.` });
    } catch (error) {
      setMessage({ text: (error as Error).message, failed: true });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageTitle
        title="Wali Kelas"
        description="Pilih guru yang menjadi wali kelas. Wali kelas memeriksa absen harian kelasnya (yang terisi dari kartu di gerbang) dan mengisinya secara manual bila perlu, misalnya siswa lupa kartu, sakit atau izin."
      />
      <Status loading={classes.loading || teachers.loading} error={classes.error ?? teachers.error} />
      {classes.data && teachers.data && (
        <Panel title={without ? `${without} kelas tahun ajaran aktif belum punya wali kelas` : 'Semua kelas tahun ajaran aktif sudah punya wali kelas'}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={allYears} onChange={(event) => setAllYears(event.target.checked)} />
              Tampilkan juga kelas tahun ajaran lain
            </label>
            <span className="text-muted-foreground">
              Guru belum ada di daftar? Tambahkan di <Link href="/guru" className="font-semibold text-primary hover:underline">Data Guru</Link>.
            </span>
          </div>
          {message && <p role={message.failed ? 'alert' : 'status'} className={message.failed ? 'mb-3 text-sm text-destructive' : 'mb-3 text-sm font-medium text-green-800'}>{message.text}</p>}
          {rows.length === 0 ? (
            <Status empty="Belum ada kelas. Buat kelas di Data Kelas." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kelas</TableHead>
                  <TableHead>Tahun ajaran</TableHead>
                  <TableHead className="text-right">Siswa</TableHead>
                  <TableHead>Wali kelas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-semibold">
                      {row.name}
                      {row.major && <span className="font-normal text-muted-foreground"> · {row.major.name}</span>}
                    </TableCell>
                    <TableCell>{row.academicYear.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.studentCount}</TableCell>
                    <TableCell>
                      <select
                        aria-label={`Wali kelas ${row.name}`}
                        className="h-8 w-full max-w-72 rounded-lg border border-input bg-card px-2 text-sm disabled:opacity-60"
                        value={row.homeroomTeacher?.id ?? ''}
                        disabled={busy === row.id}
                        onChange={(event) => assign(row, event.target.value)}
                      >
                        <option value="">Belum ada wali kelas</option>
                        {teacherList.map((teacher) => {
                          const others = (keeps.get(teacher.id) ?? []).filter((name) => name !== row.name);
                          return (
                            <option key={teacher.id} value={teacher.id}>
                              {teacher.fullName}
                              {others.length ? ` (wali ${others.join(', ')})` : ''}
                            </option>
                          );
                        })}
                      </select>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Panel>
      )}
    </>
  );
}
