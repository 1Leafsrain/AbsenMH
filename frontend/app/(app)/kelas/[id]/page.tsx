'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useSession } from '@/components/app-shell';
import { ConfirmButton, Field, Form, PageTitle, Panel, Select, Status } from '@/components/ui-kit';
import { api, useApi } from '@/lib/api';
import type { Major, SchoolClass, Teacher } from '@/lib/types';

type Detail = SchoolClass & { students: { id: string; fullName: string; studentNumber: string }[] };

export default function ClassDetail() {
  const { id } = useParams<{ id: string }>();
  const admin = useSession().me.membership?.role === 'SCHOOL_ADMIN';
  const { data, loading, error, reload } = useApi<Detail>(`/classes/${id}`);
  if (!data) return <Status loading={loading} error={error} />;
  return (
    <>
      <PageTitle
        title={`Kelas ${data.name}`}
        description={`${data.academicYear.name} · ${data.major ? `${data.major.name} · ` : ''}Wali kelas: ${data.homeroomTeacher?.fullName ?? '-'}`}
      />
      <Panel title={`Siswa (${data.students.length})`}>
        <Status empty={data.students.length === 0 ? 'Belum ada siswa di kelas ini.' : undefined} />
        <ul className="grid gap-1 text-sm">
          {data.students.map((student) => (
            <li key={student.id}>
              {student.studentNumber} · <Link className="underline" href={`/siswa/${student.id}`}>{student.fullName}</Link>
            </li>
          ))}
        </ul>
      </Panel>
      {admin && <EditClass item={data} onSaved={reload} />}
    </>
  );
}

function EditClass({ item, onSaved }: { item: SchoolClass; onSaved: () => void }) {
  const router = useRouter();
  const teachers = useApi<Teacher[]>('/teachers');
  const majors = useApi<Major[]>('/majors');
  // The selects can only show the current choice once their options have arrived.
  const ready = teachers.data && majors.data;
  return (
    <Panel title="Ubah kelas">
      <Status loading={teachers.loading || majors.loading} error={teachers.error || majors.error} />
      {ready && (
        <div className="grid gap-3">
          <Form
            key={`${item.name}|${item.gradeLevel}|${item.homeroomTeacher?.id}|${item.major?.id}`}
            submit="Simpan perubahan"
            onSubmit={async ({ gradeLevel, ...values }) => {
              await api(`/classes/${item.id}`, { method: 'PUT', body: { ...values, gradeLevel: Number(gradeLevel) } });
              onSaved();
            }}
          >
            <Field label="Nama kelas" name="name" required defaultValue={item.name} />
            <Field label="Tingkat (1-12)" name="gradeLevel" type="number" min={1} max={12} required defaultValue={item.gradeLevel} />
            <Select label="Wali kelas (opsional)" name="homeroomTeacherId" defaultValue={item.homeroomTeacher?.id ?? ''}>
              <option value="">-</option>
              {teachers.data?.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.fullName}</option>)}
            </Select>
            <Select label="Jurusan (opsional)" name="majorId" defaultValue={item.major?.id ?? ''}>
              <option value="">-</option>
              {majors.data?.map((major) => <option key={major.id} value={major.id}>{major.name}</option>)}
            </Select>
          </Form>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <p className="text-xs text-muted-foreground">Kelas yang sudah punya siswa, jadwal, atau data lain tidak dapat dihapus.</p>
            <ConfirmButton
              label="Hapus kelas"
              onConfirm={async () => {
                await api(`/classes/${item.id}`, { method: 'DELETE' });
                router.push('/kelas');
              }}
            />
          </div>
        </div>
      )}
    </Panel>
  );
}
