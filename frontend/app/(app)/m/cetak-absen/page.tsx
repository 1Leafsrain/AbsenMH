'use client';

import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { PageTitle, Select, Status } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { useApi } from '@/lib/api';
import type { SchoolClass } from '@/lib/types';

const columns = Array.from({ length: 16 }, (_, index) => index + 1);

export default function AttendanceSheet() {
  const { me, school } = useSession();
  const staff = me.membership?.role === 'SCHOOL_ADMIN' || me.membership?.role === 'TEACHER';
  const classes = useApi<SchoolClass[]>(staff ? '/classes' : null);
  const [choice, setChoice] = useState('');
  const classId = choice || classes.data?.[0]?.id || '';
  const detail = useApi<SchoolClass & { students: { id: string; fullName: string; studentNumber: string }[] }>(classId ? `/classes/${classId}` : null);
  if (!staff) return <Status error="Anda tidak memiliki akses ke halaman ini." />;

  return (
    <>
      <div className="grid gap-4 print:hidden">
        <PageTitle title="Cetak Absen" description="Lembar kosong untuk diisi dengan tangan. Absensi digital belum ada. Guru dapat mencetak kelas perwaliannya." />
        <div className="sm:max-w-xs">
          <Select label="Kelas" value={classId} onChange={(event) => setChoice(event.target.value)}>
            {classes.data?.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.academicYear.name})</option>)}
          </Select>
        </div>
        {!!detail.data?.students.length && <Button type="button" className="w-fit" onClick={() => window.print()}>Cetak lembar</Button>}
      </div>
      <Status loading={classes.loading || (!!classId && detail.loading)} error={classes.error || detail.error} empty={classes.data?.length === 0 ? 'Belum ada kelas.' : undefined} />
      {detail.data && (
        <div className="overflow-x-auto rounded-xl border bg-white p-4 text-black print:border-0 print:p-0">
          <p className="text-center font-bold">Daftar Hadir – {school?.name}</p>
          <p className="mb-3 text-center text-sm">Kelas {detail.data.name}, tahun ajaran {detail.data.academicYear.name}. Bulan: ______________</p>
          <table className="w-full border-collapse text-xs [&_td]:border [&_td]:border-black/60 [&_td]:p-1 [&_th]:border [&_th]:border-black/60 [&_th]:p-1">
            <thead>
              <tr><th>No</th><th>NIS</th><th className="text-left">Nama</th>{columns.map((column) => <th key={column} className="w-6" />)}</tr>
            </thead>
            <tbody>
              {detail.data.students.map((student, index) => (
                <tr key={student.id}>
                  <td className="text-center">{index + 1}</td><td>{student.studentNumber}</td><td>{student.fullName}</td>
                  {columns.map((column) => <td key={column} />)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
