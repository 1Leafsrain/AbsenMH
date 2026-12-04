'use client';

import {
  Activity,
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ChartColumn,
  ClipboardList,
  FileText,
  Fingerprint,
  GraduationCap,
  Info,
  Library,
  Megaphone,
  MessageCircle,
  NotebookPen,
  Store,
  Trophy,
  UserRound,
  Users,
  Vote,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { switchSchool, useSession } from '@/components/app-shell';
import { Banner, BarChart, ComingSoon, QuickAccess, StatCard, StatRow, Widget } from '@/components/dashboard-ui';
import { StudentSummary } from '@/components/student-card';
import { Panel, Status } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { useApi } from '@/lib/api';
import { type AuditRow, auditLabel } from '@/lib/audit-labels';
import { roleLabel, type SchoolClass, type Student, statusLabel } from '@/lib/types';

export default function Dashboard() {
  const role = useSession().me.membership?.role;
  if (role === 'SCHOOL_ADMIN') return <AdminHome />;
  if (role === 'TEACHER') return <TeacherHome />;
  if (role === 'STUDENT') return <StudentHome />;
  if (role === 'GUARDIAN') return <GuardianHome />;
  return <NoSchoolHome />;
}

function WelcomeBanner({ greeting = 'Selamat Datang,', name, fallbackMotto }: { greeting?: string; name?: string; fallbackMotto?: string }) {
  const { me, school } = useSession();
  return <Banner greeting={greeting} name={name ?? `${me.fullName}!`} motto={school?.motto ?? fallbackMotto} code={school?.code} />;
}

function AdminHome() {
  const { school } = useSession();
  const summary = useApi<Record<'activeStudents' | 'teachers' | 'guardians' | 'classes', number>>('/school/summary');
  const classes = useApi<SchoolClass[]>('/classes');
  const logs = useApi<AuditRow[]>('/school/audit-logs');
  const active = classes.data?.filter((item) => item.academicYear.isActive) ?? [];
  const recent = logs.data?.filter((row) => !row.action.startsWith('auth.')).slice(0, 4) ?? [];

  return (
    <>
      <WelcomeBanner greeting="Selamat Datang di" name={school?.name} />
      <Status error={summary.error} />
      <StatRow>
        <StatCard label="Jumlah Siswa" value={summary.data?.activeStudents ?? '…'} note={summary.data && `${summary.data.guardians} wali terdaftar`} icon={Users} tone="blue" href="/siswa" />
        <StatCard label="Jumlah Kelas" value={summary.data?.classes ?? '…'} note={summary.data && `${summary.data.teachers} guru`} icon={GraduationCap} tone="green" href="/kelas" />
        <StatCard label="Agenda Hari Ini" icon={CalendarDays} tone="orange" />
        <StatCard label="Pengumuman" icon={Bell} tone="purple" />
      </StatRow>
      <div className="grid gap-4 xl:grid-cols-5">
        <Widget title="Siswa per Kelas" icon={ChartColumn} className="xl:col-span-3" more={{ href: '/kelas', label: 'Data kelas' }}>
          <Status loading={classes.loading} error={classes.error} empty={classes.data && active.length === 0 ? 'Belum ada kelas di tahun ajaran aktif.' : undefined} />
          {active.length > 0 && <BarChart items={active.map((item) => ({ id: item.id, label: item.name, value: item.studentCount }))} />}
        </Widget>
        <Widget title="Aktivitas Terbaru" icon={Activity} className="xl:col-span-2" more={{ href: '/sekolah', label: 'Lihat semua' }}>
          <Status loading={logs.loading} error={logs.error} empty={logs.data && recent.length === 0 ? 'Belum ada perubahan data.' : undefined} />
          <ul className="grid gap-3">
            {recent.map((row) => (
              <li key={row.id} className="flex gap-3 text-sm">
                <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full bg-primary" />
                <div>
                  <p className="font-semibold">{auditLabel(row.action)}</p>
                  <p className="text-xs text-muted-foreground">{new Date(row.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</p>
                </div>
              </li>
            ))}
          </ul>
        </Widget>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Widget title="Prestasi Sekolah" icon={Trophy}>
          <ComingSoon>Catatan prestasi sekolah akan tampil di sini.</ComingSoon>
        </Widget>
        <section className="flex gap-4 rounded-2xl bg-navy p-5 text-white shadow-sm">
          <Megaphone aria-hidden className="size-8 shrink-0 text-gold" />
          <div>
            <h2 className="font-bold text-gold">Informasi Penting</h2>
            <p className="text-sm">Segera hadir. Pengumuman sekolah belum tersedia.</p>
          </div>
        </section>
      </div>
    </>
  );
}

function TeacherHome() {
  const classes = useApi<SchoolClass[]>('/classes');
  const list = classes.data ?? [];
  const active = list.filter((item) => item.academicYear.isActive);
  const total = active.reduce((sum, item) => sum + item.studentCount, 0);

  return (
    <>
      <WelcomeBanner fallbackMotto="Bersama Membangun Pendidikan yang Lebih Baik" />
      <StatRow>
        <StatCard label="Total Siswa" value={classes.data ? total : '…'} note="di kelas perwalian" icon={Users} tone="blue" href="/siswa" />
        <StatCard label="Kehadiran Rata-rata" icon={CalendarCheck} tone="green" />
        <StatCard label="Jumlah Kelas" value={classes.data ? active.length : '…'} note="kelas perwalian" icon={ClipboardList} tone="orange" href="/kelas" />
        <StatCard label="Modul Mengajar" icon={BookOpen} tone="purple" />
      </StatRow>
      <div className="grid gap-4 xl:grid-cols-3">
        <Widget title="Siswa per Kelas Perwalian" icon={ChartColumn} more={{ href: '/kelas', label: 'Data kelas' }}>
          <Status loading={classes.loading} error={classes.error} empty={classes.data && active.length === 0 ? 'Belum ada kelas perwalian.' : undefined} />
          {active.length > 0 && <BarChart items={active.map((item) => ({ id: item.id, label: item.name, value: item.studentCount }))} />}
        </Widget>
        <Widget title="Jadwal Mengajar Hari Ini" icon={CalendarDays}>
          <ComingSoon>Jadwal pelajaran belum tersedia.</ComingSoon>
        </Widget>
        <Widget title="Informasi Sekolah" icon={Megaphone}>
          <ComingSoon />
        </Widget>
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Widget title="Akses Cepat" icon={Zap}>
          <QuickAccess
            items={[
              { label: 'Data Siswa', icon: Users, href: '/siswa' },
              { label: 'Data Kelas', icon: GraduationCap, href: '/kelas' },
              { label: 'Absensi Siswa', icon: CalendarCheck },
              { label: 'Ujian Sekolah', icon: FileText },
              { label: 'Pemilihan Ketua', icon: Vote },
              { label: 'E-Perpus', icon: Library },
              { label: 'Tata Tertib', icon: Info },
              { label: 'Hari Libur', icon: CalendarDays },
            ]}
          />
        </Widget>
        <Widget title="Agenda Mendatang" icon={CalendarDays}>
          <ComingSoon>Agenda sekolah belum tersedia.</ComingSoon>
        </Widget>
        <Widget title="Pengingat untuk Guru" icon={Bell}>
          <ComingSoon>Pengingat rekap absensi menyusul bersama fitur absensi.</ComingSoon>
        </Widget>
      </div>
    </>
  );
}

function StudentHome() {
  const { data, loading, error } = useApi<Student>('/me/student');
  return (
    <>
      <WelcomeBanner />
      <StatRow>
        <StatCard label="Kelas" value={data ? (data.currentClass?.name ?? '-') : '…'} icon={GraduationCap} tone="blue" href="/profil" />
        <StatCard label="Status Siswa" value={data ? statusLabel[data.status] : '…'} icon={UserRound} tone="green" href="/profil" />
        <StatCard label="Agenda Hari Ini" icon={CalendarDays} tone="orange" />
        <StatCard label="Pengumuman" icon={Bell} tone="purple" />
      </StatRow>
      <div className="grid gap-4 xl:grid-cols-3">
        <Widget title="Profil Siswa" icon={UserRound} more={{ href: '/profil', label: 'Lihat detail' }}>
          <Status loading={loading} error={error} />
          {data && <StudentSummary student={data} />}
        </Widget>
        <Widget title="Ringkasan Kehadiran" icon={CalendarCheck}>
          <ComingSoon>Data kehadiran belum dicatat.</ComingSoon>
        </Widget>
        <Widget title="Jadwal Pelajaran Hari Ini" icon={CalendarDays}>
          <ComingSoon>Jadwal pelajaran belum tersedia.</ComingSoon>
        </Widget>
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Widget title="Informasi Terbaru" icon={Megaphone}>
          <ComingSoon />
        </Widget>
        <Widget title="Akses Cepat" icon={Zap}>
          <QuickAccess
            items={[
              { label: 'Profil Saya', icon: UserRound, href: '/profil' },
              { label: 'Absensi Siswa', icon: Fingerprint },
              { label: 'Ujian Digital', icon: FileText },
              { label: 'E-Perpus', icon: Library },
              { label: 'E-Kantin', icon: Store },
              { label: 'Voting Digital', icon: Vote },
              { label: 'Materi & Tugas', icon: NotebookPen },
              { label: 'Konseling BK', icon: MessageCircle },
            ]}
          />
        </Widget>
        <Widget title="Agenda Mendatang" icon={CalendarDays}>
          <ComingSoon>Agenda sekolah belum tersedia.</ComingSoon>
        </Widget>
      </div>
    </>
  );
}

function GuardianHome() {
  const { data, loading, error } = useApi<Student[]>('/guardians/me/children');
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
        <Widget title="Kehadiran Anak" icon={CalendarCheck}>
          <ComingSoon>Data kehadiran belum dicatat.</ComingSoon>
        </Widget>
        <Widget title="Agenda Mendatang" icon={CalendarDays}>
          <ComingSoon>Agenda sekolah belum tersedia.</ComingSoon>
        </Widget>
      </div>
    </>
  );
}

function NoSchoolHome() {
  const { me, memberships } = useSession();
  return (
    <>
      <WelcomeBanner />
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
