'use client';

import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { formatDate } from '@/components/bulletin';
import { Form, PageTitle, Panel, Select, Status } from '@/components/ui-kit';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, useApi } from '@/lib/api';
import { percent, type Recap } from '@/lib/attendance';
import type { Options } from '@/lib/school';

interface Row {
  studentId: string;
  fullName: string;
  studentNumber: string;
  status: string;
  startDate: string;
  endDate: string | null;
  currentClass: string | null;
}

export default function Promotion() {
  const admin = useSession().me.membership?.role === 'SCHOOL_ADMIN';
  const options = useApi<Options>(admin ? '/options' : null);
  const [choice, setChoice] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const classId = choice || options.data?.classes[0]?.id || '';
  const history = useApi<Row[]>(classId ? `/classes/${classId}/history` : null);
  const attendance = useApi<Recap>(admin && classId ? `/attendance/recap?classId=${classId}` : null);
  const attended = new Map(attendance.data?.students.map((row) => [row.studentId, row]));
  if (!admin) return <Status error="Anda tidak memiliki akses ke halaman ini." />;
  const active = history.data?.filter((row) => !row.endDate) ?? [];

  return (
    <>
      <PageTitle title="Kenaikan Kelas" description="Pindahkan siswa ke kelas berikutnya atau luluskan. Buat tahun ajaran dan kelas tujuan lebih dulu di Data Kelas." />
      <div className="sm:max-w-sm">
        <Select label="Kelas asal" value={classId} onChange={(event) => { setChoice(event.target.value); setChosen([]); }}>
          {options.data?.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select>
      </div>
      <Status loading={!!classId && history.loading} error={options.error || history.error} empty={history.data?.length === 0 ? 'Kelas ini belum pernah berisi siswa.' : undefined} />
      {active.length > 0 && (
        <Panel title="Proses siswa aktif">
          <Form
            submit={`Proses ${chosen.length} siswa`}
            onSubmit={async ({ targetClassId }) => {
              if (!chosen.length) throw new Error('Pilih siswa lebih dulu.');
              const graduate = targetClassId === 'graduate';
              if (!window.confirm(graduate ? `Luluskan ${chosen.length} siswa?` : `Pindahkan ${chosen.length} siswa?`)) return;
              await api(`/classes/${classId}/promote`, { method: 'POST', body: { studentIds: chosen, targetClassId: graduate ? undefined : targetClassId } });
              setChosen([]);
              history.reload();
            }}
          >
            <Select label="Tujuan" name="targetClassId" required defaultValue="">
              <option value="" disabled>Pilih tujuan</option>
              {options.data?.classes.filter((item) => item.id !== classId).map((item) => <option key={item.id} value={item.id}>Naik ke {item.name}</option>)}
              <option value="graduate">Luluskan</option>
            </Select>
            <fieldset className="grid gap-1 sm:col-span-2">
              <legend className="mb-1 text-sm font-medium">Siswa</legend>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={chosen.length === active.length} onChange={(event) => setChosen(event.target.checked ? active.slice(0, 100).map((row) => row.studentId) : [])} />
                Pilih semua
              </label>
              {active.map((row) => (
                <label key={row.studentId} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={chosen.includes(row.studentId)} onChange={(event) => setChosen(event.target.checked ? [...chosen, row.studentId] : chosen.filter((item) => item !== row.studentId))} />
                  {row.fullName} ({row.studentNumber})
                  <span className="text-xs text-muted-foreground">
                    hadir {percent(attended.get(row.studentId)?.rate ?? null)} · alpa {attended.get(row.studentId)?.counts.ABSENT ?? 0}
                  </span>
                </label>
              ))}
            </fieldset>
          </Form>
        </Panel>
      )}
      {!!history.data?.length && (
        <Panel title="Rekap kelas ini">
          <Status error={attendance.error} />
          <p className="mb-2 text-xs text-muted-foreground">Kehadiran dihitung dari absensi harian di kelas ini selama tahun ajarannya.</p>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow><TableHead>NIS</TableHead><TableHead>Nama</TableHead><TableHead>Masuk</TableHead><TableHead>Keluar</TableHead><TableHead>Kelas sekarang</TableHead><TableHead>Sakit</TableHead><TableHead>Izin</TableHead><TableHead>Alpa</TableHead><TableHead>% Hadir</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {history.data.map((row, index) => (
                  <TableRow key={`${row.studentId}-${index}`}>
                    <TableCell>{row.studentNumber}</TableCell>
                    <TableCell>{row.fullName}</TableCell>
                    <TableCell>{formatDate(row.startDate, { day: 'numeric', month: 'short', year: 'numeric' })}</TableCell>
                    <TableCell>{row.endDate ? formatDate(row.endDate, { day: 'numeric', month: 'short', year: 'numeric' }) : '-'}</TableCell>
                    <TableCell>{row.status === 'GRADUATED' ? 'Lulus' : (row.currentClass ?? '-')}</TableCell>
                    <TableCell>{attended.get(row.studentId)?.counts.SICK ?? 0}</TableCell>
                    <TableCell>{attended.get(row.studentId)?.counts.EXCUSED ?? 0}</TableCell>
                    <TableCell>{attended.get(row.studentId)?.counts.ABSENT ?? 0}</TableCell>
                    <TableCell>{percent(attended.get(row.studentId)?.rate ?? null)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Panel>
      )}
    </>
  );
}
