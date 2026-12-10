'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { Field, Form, PageTitle, Panel, Select, Status } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, useApi } from '@/lib/api';
import { gradeComponents } from '@/lib/grades';
import type { Options } from '@/lib/school';

const components = gradeComponents;
type Scores = Partial<Record<keyof typeof components, number>> & { average: number | null };

export default function Grades() {
  const role = useSession().me.membership?.role;
  if (role === 'SCHOOL_ADMIN' || role === 'TEACHER') return <Leger />;
  if (role === 'STUDENT' || role === 'GUARDIAN') return <MyGrades />;
  return <Status error="Anda tidak memiliki akses ke halaman ini." />;
}

interface LegerData {
  className: string;
  academicYear: string;
  subjects: { id: string; code: string; name: string }[];
  rows: { id: string; fullName: string; studentNumber: string; active: boolean; average: number | null; subjects: Record<string, Scores> }[];
}

function Leger() {
  const options = useApi<Options>('/options');
  const [classChoice, setClass] = useState('');
  const [semester, setSemester] = useState('1');
  const classId = classChoice || options.data?.classes[0]?.id || '';
  const leger = useApi<LegerData>(classId ? `/grades/leger?classId=${classId}&semester=${semester}` : null);

  return (
    <>
      <PageTitle title="Nilai & Leger" description="Nilai akhir mengikuti bobot yang ditetapkan sekolah di halaman Rapor." />
      <p className="text-sm print:hidden"><Link href="/m/rapor" className="font-semibold text-primary hover:underline">Buka rapor</Link></p>
      <Status error={options.error} empty={options.data?.classes.length === 0 ? 'Belum ada kelas.' : undefined} />
      <div className="grid gap-3 sm:max-w-lg sm:grid-cols-2 print:hidden">
        <Select label="Kelas" value={classId} onChange={(event) => setClass(event.target.value)}>
          {options.data?.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select>
        <Select label="Semester" value={semester} onChange={(event) => setSemester(event.target.value)}>
          <option value="1">1 (Ganjil)</option>
          <option value="2">2 (Genap)</option>
        </Select>
      </div>
      <Status loading={!!classId && leger.loading} error={leger.error} />
      {leger.data && (
        <>
          <Panel title={`Leger ${leger.data.className} – ${leger.data.academicYear}, semester ${semester}`}>
            {leger.data.subjects.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada mata pelajaran di jadwal kelas ini.</p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Siswa</TableHead>
                        {leger.data.subjects.map((subject) => <TableHead key={subject.id} title={subject.name}>{subject.code}</TableHead>)}
                        <TableHead>Rata-rata</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {leger.data.rows.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell>{row.fullName}{!row.active && ' (pindah)'}</TableCell>
                          {leger.data!.subjects.map((subject) => {
                            const scores = row.subjects[subject.id];
                            const detail = Object.entries(components).map(([key, label]) => `${label} ${scores[key as keyof typeof components] ?? '-'}`).join(', ');
                            return <TableCell key={subject.id} title={detail}>{scores.average ?? '-'}</TableCell>;
                          })}
                          <TableCell className="font-bold">{row.average ?? '-'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <Button type="button" variant="outline" className="mt-3 print:hidden" onClick={() => window.print()}>Cetak leger</Button>
              </>
            )}
          </Panel>
          <div className="print:hidden">
            <Panel title="Isi nilai">
              <Form
                submit="Simpan nilai"
                onSubmit={async ({ score, ...values }) => {
                  await api('/grades', { method: 'PUT', body: { ...values, classId, semester: Number(semester), score: Number(score) } });
                  leger.reload();
                }}
              >
                <Select label="Siswa" name="studentId" required>
                  {leger.data.rows.filter((row) => row.active).map((row) => <option key={row.id} value={row.id}>{row.fullName} ({row.studentNumber})</option>)}
                </Select>
                <Select label="Mata pelajaran" name="subjectId" required>
                  {leger.data.subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
                </Select>
                <Select label="Komponen" name="component" required>
                  {Object.entries(components).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </Select>
                <Field label="Nilai (0-100)" name="score" type="number" min={0} max={100} required />
              </Form>
            </Panel>
          </div>
        </>
      )}
    </>
  );
}

function MyGrades() {
  const { data, loading, error } = useApi<{ id: string; fullName: string; entries: (Scores & { academicYear: string; semester: number; subject: string })[] }[]>('/grades/mine');
  return (
    <>
      <PageTitle title="Nilai Akademik" description="Nilai akhir mengikuti bobot yang ditetapkan sekolah." />
      <p className="text-sm"><Link href="/m/rapor" className="font-semibold text-primary hover:underline">Buka rapor</Link></p>
      <Status loading={loading} error={error} empty={data?.length === 0 ? 'Belum ada data siswa.' : undefined} />
      {data?.map((student) => (
        <Panel key={student.id} title={student.fullName}>
          {student.entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada nilai.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tahun / Semester</TableHead><TableHead>Mata pelajaran</TableHead>
                    {Object.values(components).map((label) => <TableHead key={label}>{label}</TableHead>)}
                    <TableHead>Rata-rata</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {student.entries.map((entry) => (
                    <TableRow key={`${entry.academicYear}-${entry.semester}-${entry.subject}`}>
                      <TableCell>{entry.academicYear} / {entry.semester}</TableCell>
                      <TableCell>{entry.subject}</TableCell>
                      {Object.keys(components).map((key) => <TableCell key={key}>{entry[key as keyof typeof components] ?? '-'}</TableCell>)}
                      <TableCell className="font-bold">{entry.average ?? '-'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Panel>
      ))}
    </>
  );
}
