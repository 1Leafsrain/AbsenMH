'use client';

import { useSession } from '@/components/app-shell';
import { StudentSummary } from '@/components/student-card';
import { PageTitle, Panel, Status } from '@/components/ui-kit';
import { useApi } from '@/lib/api';
import type { Student } from '@/lib/types';

export default function Profile() {
  const { me, school } = useSession();
  const { data, loading, error } = useApi<Student>('/me/student');
  return (
    <>
      <PageTitle title="Profil Siswa" description={school?.name} />
      <Panel title="Data diri">
        <Status loading={loading} error={error} />
        {data && <StudentSummary student={data} />}
        <p className="mt-3 text-sm text-muted-foreground">Email akun: {me.email}</p>
      </Panel>
    </>
  );
}
