'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { PageTitle, Panel, Status } from '@/components/ui-kit';
import { useApi } from '@/lib/api';
import type { SchoolClass } from '@/lib/types';

type Detail = SchoolClass & { students: { id: string; fullName: string; studentNumber: string }[] };

export default function ClassDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error } = useApi<Detail>(`/classes/${id}`);
  if (!data) return <Status loading={loading} error={error} />;
  return (
    <>
      <PageTitle title={`Kelas ${data.name}`} description={`${data.academicYear.name} · Wali kelas: ${data.homeroomTeacher?.fullName ?? '-'}`} />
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
    </>
  );
}
