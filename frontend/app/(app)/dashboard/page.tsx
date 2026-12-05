'use client';

import { CalendarCheck, CalendarDays, Megaphone, Users } from 'lucide-react';
import Link from 'next/link';
import { switchSchool, useSession } from '@/components/app-shell';
import { ChildrenAttendance } from '@/components/attendance-widgets';
import { UpcomingAgenda, useBulletin } from '@/components/bulletin';
import { MoreLink, Widget } from '@/components/dashboard-ui';
import { StudentSummary } from '@/components/student-card';
import { Panel, Status } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { useApi } from '@/lib/api';
import { roleLabel, type Student } from '@/lib/types';
import { AdminHome } from './admin-home';
import { StudentHome } from './student-home';
import { TeacherHome } from './teacher-home';
import { WelcomeBanner } from './welcome-banner';

export default function Dashboard() {
  const role = useSession().me.membership?.role;
  if (role === 'SCHOOL_ADMIN') return <AdminHome />;
  if (role === 'TEACHER') return <TeacherHome />;
  if (role === 'STUDENT') return <StudentHome />;
  if (role === 'GUARDIAN') return <GuardianHome />;
  return <NoSchoolHome />;
}

function GuardianHome() {
  const { data, loading, error } = useApi<Student[]>('/guardians/me/children');
  const bulletin = useBulletin();
  return (
    <>
      <WelcomeBanner />
      <Widget title="Anak Saya" icon={Users}>
        <Status loading={loading} error={error} empty={data?.length === 0 ? 'Belum ada data yang terhubung.' : undefined} />
        <div className="grid gap-4 md:grid-cols-2">
          {data?.map((student) => <StudentSummary key={student.id} student={student} />)}
        </div>
      </Widget>
      <div className="grid gap-4 lg:grid-cols-2">
        <Widget title="Kehadiran Anak (bulan ini)" icon={CalendarCheck} more={<MoreLink href="/m/absensi" />}>
          <ChildrenAttendance />
        </Widget>
        <Widget title="Agenda Mendatang" icon={CalendarDays} more={<MoreLink href="/agenda" />}>
          <UpcomingAgenda state={bulletin} />
        </Widget>
      </div>
      <Widget title="Pengumuman" icon={Megaphone} more={<MoreLink href="/pengumuman" />}>
        <Status loading={bulletin.loading} error={bulletin.error} empty={bulletin.data?.announcements.length === 0 ? 'Belum ada pengumuman.' : undefined} />
        <ul className="grid gap-2">
          {bulletin.data?.announcements.map((item) => (
            <li key={item.id} className="rounded-lg bg-[#eef3fd] px-4 py-2">
              <p className="text-sm font-bold break-words">{item.title}</p>
              <p className="line-clamp-2 text-sm break-words">{item.body}</p>
            </li>
          ))}
        </ul>
      </Widget>
    </>
  );
}

function NoSchoolHome() {
  const { me, memberships } = useSession();
  return (
    <>
      <WelcomeBanner variant="plain" />
      {memberships.length > 0 && (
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
      {me.isPlatformAdmin && (
        <Panel title="Super Admin">
          <p className="text-sm">
            Kelola sekolah di <Link className="font-semibold text-primary underline" href="/platform">Daftar Sekolah</Link>. Data di
            dalam sekolah tidak dapat dibuka dari akun platform.
          </p>
        </Panel>
      )}
    </>
  );
}
