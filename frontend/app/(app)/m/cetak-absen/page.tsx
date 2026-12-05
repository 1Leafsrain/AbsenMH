'use client';

import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { formatDate } from '@/components/bulletin';
import { Field, PageTitle, Select, Status } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { useApi } from '@/lib/api';
import { monthRange, type Recap, statusCode, statusText, STATUSES } from '@/lib/attendance';
import type { SchoolClass } from '@/lib/types';

const columns = Array.from({ length: 16 }, (_, index) => index + 1);
const thisMonth = () => new Date().toLocaleDateString('en-CA').slice(0, 7);
const tableClass = 'w-full border-collapse text-xs [&_td]:border [&_td]:border-black/60 [&_td]:p-1 [&_th]:border [&_th]:border-black/60 [&_th]:p-1';

export default function AttendanceSheet() {
  const { me, school } = useSession();
  const staff = me.membership?.role === 'SCHOOL_ADMIN' || me.membership?.role === 'TEACHER';
  const classes = useApi<SchoolClass[]>(staff ? '/classes' : null);
  const [choice, setChoice] = useState('');
  const classId = choice || classes.data?.[0]?.id || '';
  const detail = useApi<SchoolClass & { students: { id: string; fullName: string; studentNumber: string }[] }>(classId ? `/classes/${classId}` : null);
  const [filled, setFilled] = useState(false);
  const [month, setMonth] = useState(thisMonth);
  const range = /^\d{4}-\d{2}$/.test(month) ? monthRange(month) : null;
  const recap = useApi<Recap>(filled && classId && range ? `/attendance/recap?classId=${classId}&from=${range.from}&to=${range.to}` : null);
  const days = range ? Array.from({ length: Number(range.to.slice(8)) }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`) : [];
  if (!staff) return <Status error="Anda tidak memiliki akses ke halaman ini." />;

  return (
    <>
      <div className="grid gap-4 print:hidden">
        <PageTitle title="Cetak Absen" description="Lembar kosong untuk diisi dengan tangan, atau absensi harian sebulan yang sudah tercatat. Guru dapat mencetak kelas perwaliannya. Pilih kertas melintang untuk lembar terisi." />
        <div className="grid gap-3 sm:max-w-2xl sm:grid-cols-3">
          <Select label="Kelas" value={classId} onChange={(event) => setChoice(event.target.value)}>
            {classes.data?.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.academicYear.name})</option>)}
          </Select>
          <Select label="Isi" value={filled ? 'filled' : 'blank'} onChange={(event) => setFilled(event.target.value === 'filled')}>
            <option value="blank">Lembar kosong</option>
            <option value="filled">Sudah terisi</option>
          </Select>
          {filled && <Field label="Bulan" type="month" value={month} onChange={(event) => setMonth(event.target.value)} />}
        </div>
        {!!(filled ? recap.data : detail.data)?.students.length && <Button type="button" className="w-fit" onClick={() => window.print()}>Cetak lembar</Button>}
      </div>
      <Status loading={classes.loading || (!!classId && (filled ? !!range && recap.loading : detail.loading))} error={classes.error || (filled ? recap.error : detail.error)} empty={classes.data?.length === 0 ? 'Belum ada kelas.' : undefined} />
      {filled && recap.data && (
        <div className="overflow-x-auto rounded-xl border bg-white p-4 text-black print:border-0 print:p-0">
          <p className="text-center font-bold">Daftar Hadir – {school?.name}</p>
          <p className="mb-3 text-center text-sm">
            Kelas {recap.data.className}, tahun ajaran {recap.data.academicYear}. Bulan: {formatDate(recap.data.from, { month: 'long', year: 'numeric' })}
          </p>
          <table className={tableClass}>
            <thead>
              <tr>
                <th>No</th><th>NIS</th><th className="text-left">Nama</th>
                {days.map((date) => <th key={date} className="w-5 !px-0">{Number(date.slice(8))}</th>)}
                {STATUSES.map((status) => <th key={status} title={statusText[status]}>{statusCode[status]}</th>)}
              </tr>
            </thead>
            <tbody>
              {recap.data.students.map((student, index) => (
                <tr key={student.studentId}>
                  <td className="text-center">{index + 1}</td><td>{student.studentNumber}</td><td className="whitespace-nowrap">{student.fullName}</td>
                  {days.map((date) => <td key={date} className="!px-0 text-center">{student.marks?.[date] ? statusCode[student.marks[date]] : ''}</td>)}
                  {STATUSES.map((status) => <td key={status} className="text-center font-semibold">{student.counts[status]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs">{STATUSES.map((status) => `${statusCode[status]} = ${statusText[status]}`).join(', ')}. Kotak kosong berarti belum dicatat.</p>
        </div>
      )}
      {!filled && detail.data && (
        <div className="overflow-x-auto rounded-xl border bg-white p-4 text-black print:border-0 print:p-0">
          <p className="text-center font-bold">Daftar Hadir – {school?.name}</p>
          <p className="mb-3 text-center text-sm">Kelas {detail.data.name}, tahun ajaran {detail.data.academicYear.name}. Bulan: ______________</p>
          <table className={tableClass}>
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
