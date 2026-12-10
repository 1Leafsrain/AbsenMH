'use client';

import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { formatDate } from '@/components/bulletin';
import { StudentPhoto } from '@/components/student-card';
import { Field, Form, PageTitle, Panel, Select, Status, TextArea } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, useApi } from '@/lib/api';
import { type Counts, percent, statusText } from '@/lib/attendance';
import { gradeComponents } from '@/lib/grades';

const components = gradeComponents;
type Component = keyof typeof components;

interface Choices {
  students: { id: string; fullName: string; studentNumber: string }[];
  academicYears: { id: string; name: string; isActive: boolean }[];
}
interface Card {
  school: { name: string; address: string | null };
  student: { id: string; fullName: string; studentNumber: string; photoFileId: string | null };
  academicYear: string;
  semester: number;
  className: string | null;
  major: string | null;
  homeroomTeacher: string | null;
  signer: string | null;
  passingScore: number;
  weights: Record<Component, number> | null;
  subjects: (Partial<Record<Component, number>> & { subject: string; average: number | null; predicate: string | null; passed: boolean | null })[];
  average: number | null;
  note: string | null;
  achievements: { title: string; level: string | null; date: string }[];
  activities: string[];
  /** Daily roll call of the semester; empty until the school sets when semester 2 begins. */
  attendance: { counts: Counts; total: number; rate: number | null } | null;
  canWriteNote: boolean;
}

export default function ReportCards() {
  const role = useSession().me.membership?.role;
  if (!role) return <Status error="Anda tidak memiliki akses ke halaman ini." />;
  return <Chooser admin={role === 'SCHOOL_ADMIN'} />;
}

function Chooser({ admin }: { admin: boolean }) {
  const choices = useApi<Choices>('/report-cards/choices');
  const [studentChoice, setStudent] = useState('');
  const [yearChoice, setYear] = useState('');
  const [semester, setSemester] = useState('1');
  // Bumped when the grading rules change, so the card is rebuilt.
  const [rules, setRules] = useState(0);
  const years = choices.data?.academicYears;
  const studentId = studentChoice || choices.data?.students[0]?.id || '';
  const yearId = yearChoice || (years?.find((year) => year.isActive) ?? years?.[0])?.id || '';
  const query = studentId && yearId ? `studentId=${studentId}&academicYearId=${yearId}&semester=${semester}` : '';

  return (
    <>
      <div className="print:hidden">
        <PageTitle title="Rapor" description="Disusun dari nilai, catatan wali kelas, prestasi, dan ekstrakurikuler." />
      </div>
      {admin && (
        <div className="print:hidden">
          <GradingSettings onSaved={() => setRules(rules + 1)} />
        </div>
      )}
      <Status loading={choices.loading} error={choices.error} empty={choices.data && !query ? 'Belum ada siswa atau tahun ajaran yang bisa ditampilkan.' : undefined} />
      {query && (
        <>
          <div className="grid gap-3 sm:grid-cols-3 print:hidden">
            <Select label="Siswa" value={studentId} onChange={(event) => setStudent(event.target.value)}>
              {choices.data?.students.map((item) => <option key={item.id} value={item.id}>{item.fullName} ({item.studentNumber})</option>)}
            </Select>
            <Select label="Tahun ajaran" value={yearId} onChange={(event) => setYear(event.target.value)}>
              {years?.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}
            </Select>
            <Select label="Semester" value={semester} onChange={(event) => setSemester(event.target.value)}>
              <option value="1">1 (Ganjil)</option>
              <option value="2">2 (Genap)</option>
            </Select>
          </div>
          <ReportCard key={`${query}:${rules}`} query={query} yearId={yearId} />
        </>
      )}
    </>
  );
}

function ReportCard({ query, yearId }: { query: string; yearId: string }) {
  const { data, loading, error, reload } = useApi<Card>(`/report-cards?${query}`);
  if (!data) return <Status loading={loading} error={error} />;
  const identity = [
    ['Nama', data.student.fullName],
    ['NIS', data.student.studentNumber],
    ['Kelas', data.className ?? '-'],
    ['Jurusan', data.major ?? '-'],
    ['Tahun ajaran', `${data.academicYear}, semester ${data.semester}`],
    ['Wali kelas', data.homeroomTeacher ?? '-'],
  ];
  return (
    <>
      <article className="grid gap-4 rounded-xl border bg-card p-5 print:border-0 print:p-0">
        <header className="text-center">
          <h2 className="text-lg font-bold">Laporan Hasil Belajar</h2>
          <p className="font-semibold">{data.school.name}</p>
          {data.school.address && <p className="text-sm text-muted-foreground">{data.school.address}</p>}
        </header>
        <div className="flex flex-wrap items-start gap-4">
          {data.student.photoFileId && <StudentPhoto student={data.student} />}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 text-sm">
            {identity.map(([label, value]) => (
              <div key={label} className="col-span-2 grid grid-cols-subgrid">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mata pelajaran</TableHead>
                {Object.values(components).map((label) => <TableHead key={label}>{label}</TableHead>)}
                <TableHead>Nilai akhir</TableHead>
                <TableHead>Predikat</TableHead>
                <TableHead>Keterangan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.subjects.map((row) => (
                <TableRow key={row.subject}>
                  <TableCell>{row.subject}</TableCell>
                  {(Object.keys(components) as Component[]).map((key) => <TableCell key={key}>{row[key] ?? '-'}</TableCell>)}
                  <TableCell className="font-bold">{row.average ?? '-'}</TableCell>
                  <TableCell>{row.predicate ?? '-'}</TableCell>
                  <TableCell>{row.passed === null ? '-' : row.passed ? 'Tuntas' : 'Belum tuntas'}</TableCell>
                </TableRow>
              ))}
              {data.subjects.length === 0 && (
                <TableRow><TableCell colSpan={7}>Belum ada nilai pada semester ini.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <p className="text-sm">
          <strong>Rata-rata: {data.average ?? '-'}</strong>. Batas tuntas {data.passingScore}.{' '}
          {data.weights
            ? `Bobot: ${(Object.keys(components) as Component[]).map((key) => `${components[key]} ${data.weights![key]}%`).join(', ')}. Komponen yang belum dinilai tidak dihitung.`
            : 'Nilai akhir adalah rata-rata biasa.'}
        </p>
        {data.achievements.length > 0 && (
          <section className="text-sm">
            <h3 className="font-semibold">Prestasi</h3>
            <ul className="list-disc pl-5">
              {data.achievements.map((item, index) => (
                <li key={index}>{item.title}{item.level && ` (${item.level})`}, {formatDate(item.date)}</li>
              ))}
            </ul>
          </section>
        )}
        {data.activities.length > 0 && (
          <p className="text-sm"><strong>Ekstrakurikuler:</strong> {data.activities.join(', ')}</p>
        )}
        <p className="text-sm">
          <strong>Kehadiran:</strong>{' '}
          {data.attendance === null
            ? 'Belum dapat dihitung. Admin perlu mengisi tanggal mulai semester 2 pada tahun ajaran.'
            : data.attendance.total === 0
              ? 'Belum ada absensi harian pada semester ini.'
              : `${percent(data.attendance.rate)} hadir. ${(['PRESENT', 'LATE', 'SICK', 'EXCUSED', 'ABSENT'] as const).map((status) => `${statusText[status]} ${data.attendance!.counts[status]}`).join(', ')}.`}
        </p>
        <section className="text-sm">
          <h3 className="font-semibold">Catatan wali kelas</h3>
          <p className="break-words whitespace-pre-line">{data.note ?? '-'}</p>
        </section>
        <div className="mt-4 grid grid-cols-2 gap-6 text-center text-sm">
          <div>
            <p>Wali kelas</p>
            <p className="mt-16 font-semibold">{data.homeroomTeacher ?? '........................'}</p>
          </div>
          <div>
            <p>Kepala sekolah</p>
            <p className="mt-16 font-semibold">{data.signer ?? '........................'}</p>
          </div>
        </div>
      </article>
      <Button type="button" className="w-fit print:hidden" onClick={() => window.print()}>Cetak rapor</Button>
      {data.canWriteNote && data.className && (
        <div className="print:hidden">
          <Panel title="Catatan wali kelas">
            <Form
              key={data.note ?? ''}
              submit="Simpan catatan"
              onSubmit={async ({ note }) => {
                if (!note) throw new Error('Catatan tidak boleh kosong.');
                await api('/report-cards/note', {
                  method: 'PUT',
                  body: { studentId: data.student.id, academicYearId: yearId, semester: data.semester, note },
                });
                reload();
              }}
            >
              <TextArea label="Catatan" name="note" required maxLength={2000} defaultValue={data.note ?? ''} />
            </Form>
          </Panel>
        </div>
      )}
    </>
  );
}

function GradingSettings({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid gap-2">
      <Button type="button" variant="outline" className="w-fit" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Tutup pengaturan penilaian' : 'Pengaturan penilaian'}
      </Button>
      {open && <GradingForm onSaved={onSaved} />}
    </div>
  );
}

interface Grading {
  weightAssignment: number | null;
  weightDaily: number | null;
  weightMidterm: number | null;
  weightFinal: number | null;
  passingScore: number;
  reportSigner: string | null;
}

function GradingForm({ onSaved }: { onSaved: () => void }) {
  const { data, loading, error, reload } = useApi<Grading>('/settings/grading');
  const [saved, setSaved] = useState(false);
  return (
    <Panel title="Bobot nilai dan rapor">
      <Status loading={loading} error={error} />
      {data && (
        <>
          <p className="mb-3 text-sm text-muted-foreground">
            Jumlah keempat bobot harus 100. Kosongkan keempatnya untuk memakai rata-rata biasa. Nilai harian adalah rata-rata semua Ujian Harian pada semester itu. Perubahan berlaku juga untuk semester yang sudah lewat.
          </p>
          <Form
            key={JSON.stringify(data)}
            submit="Simpan pengaturan"
            onSubmit={async ({ reportSigner, ...numbers }) => {
              setSaved(false);
              await api('/settings/grading', {
                method: 'PUT',
                body: { reportSigner, ...Object.fromEntries(Object.entries(numbers).map(([name, value]) => [name, Number(value)])) },
              });
              setSaved(true);
              reload();
              onSaved();
            }}
          >
            <Field label="Bobot tugas (%)" name="weightAssignment" type="number" min={0} max={100} defaultValue={data.weightAssignment ?? ''} />
            <Field label="Bobot harian (%)" name="weightDaily" type="number" min={0} max={100} defaultValue={data.weightDaily ?? ''} />
            <Field label="Bobot UTS (%)" name="weightMidterm" type="number" min={0} max={100} defaultValue={data.weightMidterm ?? ''} />
            <Field label="Bobot UAS (%)" name="weightFinal" type="number" min={0} max={100} defaultValue={data.weightFinal ?? ''} />
            <Field label="Batas tuntas" name="passingScore" type="number" min={0} max={100} defaultValue={data.passingScore} />
            <Field label="Nama kepala sekolah" name="reportSigner" maxLength={120} defaultValue={data.reportSigner ?? ''} />
          </Form>
          {saved && <p role="status" className="mt-2 text-sm font-semibold text-green-700">Pengaturan tersimpan.</p>}
        </>
      )}
    </Panel>
  );
}
