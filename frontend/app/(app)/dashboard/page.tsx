'use client';

import Link from 'next/link';
import { switchSchool, useSession } from '@/components/app-shell';
import { PageTitle, Panel, Status } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { useApi } from '@/lib/api';
import { roleLabel, type SchoolClass, type Student, statusLabel } from '@/lib/types';

export default function Dashboard() {
  const { me, memberships } = useSession();
  const role = me.membership?.role;

  return (
    <>
      <PageTitle title={`Halo, ${me.fullName}`} description={role ? roleLabel[role] : undefined} />
      {role === 'SCHOOL_ADMIN' && <AdminHome />}
      {role === 'TEACHER' && <TeacherHome />}
      {role === 'GUARDIAN' && <StudentCards path="/guardians/me/children" title="Anak saya" />}
      {role === 'STUDENT' && <StudentCards path="/me/student" title="Profil saya" />}
      {!role && memberships.length > 0 && (
        <Panel title="Pilih sekolah">
          <div className="flex flex-wrap gap-2">
            {memberships.map((item) => (
              <Button key={item.id} variant="outline" onClick={() => switchSchool(item.id)}>
                {item.schoolName} ({roleLabel[item.role]})
              </Button>
            ))}
          </div>
        </Panel>
      )}
      {!role && me.isPlatformAdmin && (
        <Panel title="Super Admin">
          <p className="text-sm">
            Kelola sekolah di <Link className="underline" href="/platform">Daftar Sekolah</Link>. Data di dalam sekolah tidak
            dapat dibuka dari akun platform.
          </p>
        </Panel>
      )}
    </>
  );
}

function AdminHome() {
  const { data, loading, error } = useApi<Record<'activeStudents' | 'teachers' | 'guardians' | 'classes', number>>('/school/summary');
  if (!data) return <Status loading={loading} error={error} />;
  const cards = [
    ['Siswa aktif', data.activeStudents, '/siswa'],
    ['Guru', data.teachers, '/guru'],
    ['Wali', data.guardians, '/siswa'],
    ['Kelas tahun aktif', data.classes, '/kelas'],
  ] as const;
  return (
    <div className="grid gap-3 sm:grid-cols-4">
      {cards.map(([label, value, href]) => (
        <Link key={label} href={href}>
          <Panel title={label}>
            <p className="text-3xl font-semibold">{value}</p>
          </Panel>
        </Link>
      ))}
    </div>
  );
}

function TeacherHome() {
  const { data, loading, error } = useApi<SchoolClass[]>('/classes');
  return (
    <Panel title="Kelas perwalian">
      <Status loading={loading} error={error} empty={data?.length === 0 ? 'Belum ada kelas perwalian.' : undefined} />
      <ul className="grid gap-2">
        {data?.map((item) => (
          <li key={item.id}>
            <Link className="underline" href={`/kelas/${item.id}`}>{item.name}</Link>{' '}
            <span className="text-sm text-muted-foreground">{item.studentCount} siswa</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function StudentCards({ path, title }: { path: string; title: string }) {
  const { data, loading, error } = useApi<Student | Student[]>(path);
  const students = data ? [data].flat() : [];
  return (
    <section className="grid gap-3">
      <h2 className="font-medium">{title}</h2>
      <Status loading={loading} error={error} empty={data && students.length === 0 ? 'Belum ada data yang terhubung.' : undefined} />
      <div className="grid gap-3 sm:grid-cols-2">
        {students.map((student) => (
          <Panel key={student.id} title={student.fullName}>
            <dl className="grid grid-cols-2 gap-1 text-sm">
              <dt className="text-muted-foreground">NIS</dt>
              <dd>{student.studentNumber}</dd>
              <dt className="text-muted-foreground">Kelas</dt>
              <dd>{student.currentClass?.name ?? '-'}</dd>
              <dt className="text-muted-foreground">Status</dt>
              <dd>{statusLabel[student.status]}</dd>
            </dl>
          </Panel>
        ))}
      </div>
    </section>
  );
}
