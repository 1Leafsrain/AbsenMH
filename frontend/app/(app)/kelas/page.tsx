'use client';

import Link from 'next/link';
import { useSession } from '@/components/app-shell';
import { Field, Form, PageTitle, Panel, Select, Status } from '@/components/ui-kit';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, useApi } from '@/lib/api';
import type { AcademicYear, Major, SchoolClass, Teacher } from '@/lib/types';

export default function Classes() {
  const admin = useSession().me.membership?.role === 'SCHOOL_ADMIN';
  const classes = useApi<SchoolClass[]>('/classes');
  const years = useApi<AcademicYear[]>('/academic-years');
  const teachers = useApi<Teacher[]>(admin ? '/teachers' : null);
  const majors = useApi<Major[]>(admin ? '/majors' : null);

  return (
    <>
      <PageTitle title="Kelas" />
      {admin && <p className="text-sm"><Link href="/m/jurusan" className="font-semibold text-primary hover:underline">Kelola jurusan</Link></p>}
      <Status loading={classes.loading} error={classes.error} empty={classes.data?.length === 0 ? 'Belum ada kelas.' : undefined} />
      {!!classes.data?.length && (
        <div className="rounded-2xl border bg-card p-2 shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kelas</TableHead>
                <TableHead>Jurusan</TableHead>
                <TableHead>Tahun ajaran</TableHead>
                <TableHead>Wali kelas</TableHead>
                <TableHead>Siswa</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {classes.data.map((item) => (
                <TableRow key={item.id}>
                  <TableCell><Link className="font-medium text-primary hover:underline" href={`/kelas/${item.id}`}>{item.name}</Link></TableCell>
                  <TableCell>{item.major?.code ?? '-'}</TableCell>
                  <TableCell>{item.academicYear.name}{item.academicYear.isActive ? ' (aktif)' : ''}</TableCell>
                  <TableCell>{item.homeroomTeacher?.fullName ?? '-'}</TableCell>
                  <TableCell>{item.studentCount}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {admin && (
        <>
          <Panel title="Tambah kelas">
            <Form
              submit="Simpan kelas"
              onSubmit={async ({ gradeLevel, ...values }) => {
                await api('/classes', { method: 'POST', body: { ...values, gradeLevel: Number(gradeLevel) } });
                classes.reload();
              }}
            >
              <Field label="Nama kelas" name="name" required placeholder="10-C" />
              <Field label="Tingkat (1-12)" name="gradeLevel" type="number" min={1} max={12} required />
              <Select label="Tahun ajaran" name="academicYearId" required>
                {years.data?.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}
              </Select>
              <Select label="Wali kelas (opsional)" name="homeroomTeacherId">
                <option value="">-</option>
                {teachers.data?.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.fullName}</option>)}
              </Select>
              <Select label="Jurusan (opsional)" name="majorId">
                <option value="">-</option>
                {majors.data?.map((major) => <option key={major.id} value={major.id}>{major.name}</option>)}
              </Select>
            </Form>
          </Panel>
          <Panel title="Tambah tahun ajaran">
            <Form
              submit="Simpan tahun ajaran"
              onSubmit={async ({ isActive, ...values }) => {
                await api('/academic-years', { method: 'POST', body: { ...values, isActive: isActive === 'yes' } });
                years.reload();
                classes.reload();
              }}
            >
              <Field label="Nama" name="name" required placeholder="2027/2028" />
              <Select label="Jadikan aktif" name="isActive">
                <option value="no">Tidak</option>
                <option value="yes">Ya</option>
              </Select>
              <Field label="Mulai" name="startDate" type="date" required />
              <Field label="Selesai" name="endDate" type="date" required />
              <Field label="Awal semester 2 (opsional)" name="secondSemesterStart" type="date" />
            </Form>
          </Panel>
          <Panel title="Awal semester 2">
            <p className="mb-3 text-sm text-muted-foreground">Dipakai untuk membagi kehadiran per semester di rapor. Kosongkan untuk menghapus.</p>
            <Form
              submit="Simpan tanggal"
              onSubmit={async ({ academicYearId, secondSemesterStart }) => {
                await api(`/academic-years/${academicYearId}/semester`, { method: 'PUT', body: { secondSemesterStart: secondSemesterStart || null } });
                years.reload();
              }}
            >
              <Select label="Tahun ajaran" name="academicYearId" required>
                {years.data?.map((year) => (
                  <option key={year.id} value={year.id}>{year.name}{year.secondSemesterStart ? ` (semester 2 mulai ${year.secondSemesterStart})` : ''}</option>
                ))}
              </Select>
              <Field label="Awal semester 2" name="secondSemesterStart" type="date" />
            </Form>
          </Panel>
        </>
      )}
    </>
  );
}
