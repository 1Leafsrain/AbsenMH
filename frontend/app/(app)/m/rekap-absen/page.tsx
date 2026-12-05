'use client';

import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { formatDate } from '@/components/bulletin';
import { Field, PageTitle, Select, Status } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useApi } from '@/lib/api';
import { type ClassChoices, downloadCsv, percent, type Recap, STATUSES, statusText } from '@/lib/attendance';

const DAILY = 'daily';

export default function AttendanceRecap() {
  const { me, school } = useSession();
  const staff = me.membership?.role === 'SCHOOL_ADMIN' || me.membership?.role === 'TEACHER';
  const choices = useApi<ClassChoices>(staff ? '/attendance/classes' : null);
  const [classChoice, setClass] = useState('');
  const [subjectChoice, setSubject] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const classes = choices.data?.classes.filter((item) => item.daily || item.subjects.length) ?? [];
  const current = classes.find((item) => item.id === classChoice) ?? classes.find((item) => item.active && item.daily) ?? classes[0];
  const kinds = current
    ? [...(current.daily ? [{ value: DAILY, label: 'Harian' }] : []), ...current.subjects.map((item) => ({ value: item.id, label: item.name }))]
    : [];
  const kind = kinds.some((item) => item.value === subjectChoice) ? subjectChoice : (kinds[0]?.value ?? '');
  const query = new URLSearchParams({
    classId: current?.id ?? '',
    ...(kind === DAILY ? {} : { subjectId: kind }),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  });
  const recap = useApi<Recap>(current && kind ? `/attendance/recap?${query}` : null);
  if (!staff) return <Status error="Anda tidak memiliki akses ke halaman ini." />;
  const data = recap.data;
  const period = data ? `${formatDate(data.from)} – ${formatDate(data.to)}` : '';

  function exportCsv(result: Recap) {
    downloadCsv(`rekap-absen-${result.className}-${result.from}-${result.to}.csv`, [
      ['NIS', 'Nama', ...STATUSES.map((status) => statusText[status]), 'Jumlah catatan', 'Persentase hadir'],
      ...result.students.map((student) => [
        student.studentNumber,
        student.fullName,
        ...STATUSES.map((status) => student.counts[status]),
        student.total,
        percent(student.rate),
      ]),
    ]);
  }

  return (
    <>
      <div className="grid gap-4 print:hidden">
        <PageTitle title="Rekap Absen" description="Jumlah per siswa, misalnya sebagai bahan kenaikan kelas. Tanpa tanggal, rekap mencakup tahun ajaran kelas sampai hari ini." />
        <Status loading={choices.loading} error={choices.error} empty={choices.data && classes.length === 0 ? 'Belum ada kelas yang dapat Anda rekap.' : undefined} />
        {current && (
          <div className="grid gap-3 sm:max-w-4xl sm:grid-cols-4">
            <Select label="Kelas" value={current.id} onChange={(event) => setClass(event.target.value)}>
              {classes.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.academicYear})</option>)}
            </Select>
            <Select label="Absensi" value={kind} onChange={(event) => setSubject(event.target.value)}>
              {kinds.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select>
            <Field label="Dari" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            <Field label="Sampai" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </div>
        )}
        {!!data?.students.length && (
          <div className="flex gap-2">
            <Button type="button" onClick={() => window.print()}>Cetak rekap</Button>
            <Button type="button" variant="outline" onClick={() => exportCsv(data)}>Unduh CSV</Button>
          </div>
        )}
      </div>
      {current && <Status loading={recap.loading} error={recap.error} empty={data?.students.length === 0 ? 'Tidak ada siswa pada rentang ini.' : undefined} />}
      {!!data?.students.length && (
        <div className="overflow-x-auto rounded-xl border bg-card p-4 print:border-0 print:p-0">
          <p className="text-center font-bold">Rekap Absensi {data.subject ?? 'Harian'} – {school?.name}</p>
          <p className="mb-3 text-center text-sm">
            Kelas {data.className}, tahun ajaran {data.academicYear}. {period}. Tercatat {data.recordedDays} hari.
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>NIS</TableHead><TableHead>Nama</TableHead>
                {STATUSES.map((status) => <TableHead key={status} className="text-right">{statusText[status]}</TableHead>)}
                <TableHead className="text-right">% Hadir</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.students.map((student) => (
                <TableRow key={student.studentId}>
                  <TableCell>{student.studentNumber}</TableCell>
                  <TableCell>{student.fullName}</TableCell>
                  {STATUSES.map((status) => <TableCell key={status} className="text-right tabular-nums">{student.counts[status]}</TableCell>)}
                  <TableCell className="text-right font-semibold tabular-nums">{percent(student.rate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="mt-2 text-xs text-muted-foreground">Persentase hadir menghitung hadir dan terlambat dari seluruh catatan siswa.</p>
        </div>
      )}
    </>
  );
}
