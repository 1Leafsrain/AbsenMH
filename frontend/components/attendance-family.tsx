'use client';

// What a student, or a guardian for each child, can see of the attendance ticked at school.
import { useState } from 'react';
import { formatDate } from '@/components/bulletin';
import { Donut } from '@/components/charts';
import { Field, Panel, Select, Status } from '@/components/ui-kit';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useApi } from '@/lib/api';
import { type AttendanceSummary, donutParts, type History, monthRange, percent, statusText } from '@/lib/attendance';

export function FamilyAttendance() {
  const summary = useApi<AttendanceSummary>('/attendance/summary');
  const [studentChoice, setStudent] = useState('');
  const [monthChoice, setMonth] = useState('');
  const students = summary.data?.students ?? [];
  const studentId = students.find((item) => item.id === studentChoice)?.id ?? students[0]?.id;
  const month = monthChoice || summary.data?.month || '';
  const range = month ? monthRange(month) : null;
  const history = useApi<History>(studentId && range ? `/attendance/students/${studentId}?from=${range.from}&to=${range.to}` : null);

  return (
    <>
      <Status loading={summary.loading} error={summary.error} empty={summary.data && students.length === 0 ? 'Belum ada data siswa yang terhubung.' : undefined} />
      {studentId && (
        <>
          <div className="grid gap-3 sm:max-w-lg sm:grid-cols-2">
            {students.length > 1 && (
              <Select label="Anak" value={studentId} onChange={(event) => setStudent(event.target.value)}>
                {students.map((item) => <option key={item.id} value={item.id}>{item.fullName}</option>)}
              </Select>
            )}
            <Field label="Bulan" type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
          </div>
          <Status loading={history.loading} error={history.error} />
          {history.data && (
            <>
              <Panel title={`Absensi harian · ${history.data.student.fullName}`}>
                {history.data.daily.total ? (
                  <div className="max-w-md"><Donut parts={donutParts(history.data.daily.counts)} headline={percent(history.data.daily.rate)} caption="Hadir" /></div>
                ) : (
                  <p className="text-sm text-muted-foreground">Belum ada absensi harian pada bulan ini.</p>
                )}
              </Panel>
              <Panel title="Rincian">
                <Status empty={history.data.marks.length === 0 ? 'Belum ada catatan pada bulan ini.' : undefined} />
                {history.data.marks.length > 0 && (
                  <Table>
                    <TableHeader>
                      <TableRow><TableHead>Tanggal</TableHead><TableHead>Absensi</TableHead><TableHead>Keterangan</TableHead><TableHead>Catatan</TableHead></TableRow>
                    </TableHeader>
                    <TableBody>
                      {history.data.marks.map((mark) => (
                        <TableRow key={mark.id}>
                          <TableCell className="whitespace-nowrap">{formatDate(mark.date, { weekday: 'short', day: 'numeric', month: 'short' })}</TableCell>
                          <TableCell>{mark.subject ?? 'Harian'}</TableCell>
                          <TableCell className="font-semibold">{statusText[mark.status]}</TableCell>
                          <TableCell className="whitespace-normal">{mark.note ?? '-'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Panel>
            </>
          )}
        </>
      )}
    </>
  );
}
