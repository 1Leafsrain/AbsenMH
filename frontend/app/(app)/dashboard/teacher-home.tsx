'use client';

import {
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ChartColumn,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileCheck,
  Info,
  Library,
  Megaphone,
  Users,
  UsersRound,
  Vote,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useSession } from '@/components/app-shell';
import { type BulletinState, postedOn, Thumbnail, UpcomingAgenda, useBulletin } from '@/components/bulletin';
import { Bars } from '@/components/charts';
import { ComingSoon, MoreLink, Period, QuickAccess, StatCard, StatRow, type Tone, Widget } from '@/components/dashboard-ui';
import { TodayLessons } from '@/components/today-lessons';
import { Status } from '@/components/ui-kit';
import { useApi } from '@/lib/api';
import type { Demo } from '@/lib/demo';
import type { SchoolClass } from '@/lib/types';
import { WelcomeBanner } from './welcome-banner';

const upper = 'grid gap-4 xl:grid-cols-[514fr_431fr_356fr]';
const lower = 'grid gap-4 xl:grid-cols-[499fr_449fr_352fr]';
const fallbackMotto = 'Bersama Membangun Pendidikan yang Lebih Baik';

const shortcuts: { label: string; icon: typeof Users; href: string; tone: Tone }[] = [
  { label: 'Absensi Siswa', icon: UsersRound, href: '/fitur/absensi', tone: 'blue' },
  { label: 'Ujian Sekolah', icon: FileCheck, href: '/m/ujian', tone: 'purple' },
  { label: 'Pemilihan Ketua', icon: Vote, href: '/m/pemilihan', tone: 'green' },
  { label: 'E-Perpus', icon: Library, href: '/m/e-perpus', tone: 'orange' },
  { label: 'Modul Mengajar', icon: BookOpen, href: '/m/modul-mengajar', tone: 'blue' },
  { label: 'Tata Tertib', icon: Info, href: '/m/tata-tertib', tone: 'blue' },
  { label: 'Agenda Sekolah', icon: Users, href: '/agenda', tone: 'blue' },
  { label: 'Hari Libur', icon: CalendarDays, href: '/agenda?kategori=libur', tone: 'blue' },
];

export function TeacherHome() {
  const { school, demo } = useSession();
  const bulletin = useBulletin();
  return (
    <div className="grid gap-4">
      {demo ? (
        <WelcomeBanner variant="teacher" name="Bapak/Ibu Guru!" motto={demo.teacher.motto} />
      ) : (
        <WelcomeBanner variant="teacher" motto={school?.motto ?? fallbackMotto} />
      )}
      {demo ? <SampleContent demo={demo.teacher} bulletin={bulletin} /> : <LiveContent bulletin={bulletin} />}
    </div>
  );
}

type Card = Omit<React.ComponentProps<typeof StatCard>, 'label' | 'icon' | 'tone' | 'square'>;

/** Teaching modules shared in the school. */
function useModuleCard(): Card {
  const { data, nextCursor, error } = useApi<unknown[]>('/materials?group=module&limit=100');
  const value = data ? `${data.length}${nextCursor ? '+' : ''}` : error ? '-' : '…';
  return { value, trend: 'Lihat Modul', direction: 'flat', href: '/m/modul-mengajar' };
}

function Statistics({ values }: { values: Record<'students' | 'attendance' | 'classes', Card> }) {
  const modules = useModuleCard();
  return (
    <StatRow>
      <StatCard square label="Total Siswa" icon={Users} filled tone="blue" href="/siswa" {...values.students} />
      <StatCard square label="Kehadiran Rata-rata" icon={CalendarCheck} tone="green" {...values.attendance} />
      <StatCard square label="Jumlah Kelas" icon={ClipboardCheck} tone="orange" href="/kelas" {...values.classes} />
      <StatCard square label="Modul Mengajar" icon={BookOpen} tone="purple" {...modules} />
    </StatRow>
  );
}

function Shortcuts() {
  return (
    <Widget title="Akses Cepat" icon={Zap} iconClass="fill-amber-400 text-amber-500" more={<MoreLink href="/m" />}>
      <QuickAccess columns={4} items={shortcuts} />
    </Widget>
  );
}

const navyLink = 'text-white';

function SchoolNews({ bulletin, images }: { bulletin: BulletinState; images?: string[] }) {
  const items = bulletin.data?.announcements ?? [];
  return (
    <Widget navy title="Informasi Sekolah" icon={Megaphone} more={<MoreLink href="/pengumuman" className={navyLink} />}>
      <Status loading={bulletin.loading} error={bulletin.error} empty={bulletin.data && items.length === 0 ? 'Belum ada pengumuman.' : undefined} />
      <ul className="grid flex-1 content-center divide-y">
        {items.map((item, index) => (
          <li key={item.id}>
            <Link href="/pengumuman" className="flex min-h-[3.4rem] items-center gap-3.5 rounded-lg hover:bg-accent">
              <Thumbnail image={images?.[index]} className="h-[2.9rem] w-[4.75rem]" />
              <span className="mr-auto min-w-0 leading-snug">
                <span className="block truncate text-[0.85rem] font-bold">{item.title}</span>
                <span className="block text-[0.76rem]">{postedOn(item.createdAt)}</span>
              </span>
              <ChevronRight aria-hidden className="size-5 shrink-0" strokeWidth={2.5} />
            </Link>
          </li>
        ))}
      </ul>
    </Widget>
  );
}

function Agenda({ bulletin }: { bulletin: BulletinState }) {
  return (
    <Widget title="Agenda Mendatang" icon={CalendarDays} more={<MoreLink href="/agenda" />}>
      <UpcomingAgenda state={bulletin} />
    </Widget>
  );
}

function SampleContent({ demo, bulletin }: { demo: Demo['teacher']; bulletin: BulletinState }) {
  return (
    <>
      <Statistics
        values={{
          students: demo.stats.students,
          attendance: demo.stats.attendance,
          classes: demo.stats.classes,
        }}
      />
      <div className={upper}>
        <Widget
          navy
          title="Rekap Kehadiran Kelas"
          icon={ChartColumn}
          action={<Period className="border-0 bg-transparent px-0 shadow-none">Hari Ini</Period>}
        >
          <Bars items={demo.attendanceByClass} max={100} suffix="%" />
        </Widget>
        <TeachingToday bulletin={bulletin} />
        <SchoolNews bulletin={bulletin} images={demo.newsImages} />
      </div>
      <div className={lower}>
        <Shortcuts />
        <Agenda bulletin={bulletin} />
        <Reminder>
          <div className="flex flex-1 items-center gap-6 px-3">
            <span aria-hidden className="relative shrink-0 text-[#0e2d68]">
              <ClipboardList className="size-28 fill-white" strokeWidth={1.6} />
              <Clock className="absolute -right-3 -bottom-1 size-14 rounded-full fill-white" strokeWidth={2} />
            </span>
            <div className="grid justify-items-start gap-4">
              <p className="max-w-[12rem] text-[0.98rem] leading-snug font-bold whitespace-pre-line">{demo.reminder}</p>
              <Link href="/fitur/absensi" className="rounded-full bg-[#0b2457] px-8 py-2 text-[0.8rem] font-semibold whitespace-nowrap text-white hover:bg-[#143a85]">
                Lihat Detail →
              </Link>
            </div>
          </div>
        </Reminder>
      </div>
    </>
  );
}

function LiveContent({ bulletin }: { bulletin: BulletinState }) {
  const classes = useApi<SchoolClass[]>('/classes');
  const active = classes.data?.filter((item) => item.academicYear.isActive) ?? [];
  const total = active.reduce((sum, item) => sum + item.studentCount, 0);
  return (
    <>
      <Statistics
        values={{
          students: { value: classes.data ? total : '…', note: 'di kelas perwalian' },
          attendance: {},
          classes: { value: classes.data ? active.length : '…', note: 'kelas perwalian' },
        }}
      />
      <div className={upper}>
        <Widget navy title="Siswa per Kelas Perwalian" icon={ChartColumn}>
          <Status loading={classes.loading} error={classes.error} empty={classes.data && active.length === 0 ? 'Belum ada kelas perwalian.' : undefined} />
          {active.length > 0 && <Bars items={active.map((item) => ({ label: item.name, value: item.studentCount }))} />}
        </Widget>
        <TeachingToday bulletin={bulletin} />
        <SchoolNews bulletin={bulletin} />
      </div>
      <div className={lower}>
        <Shortcuts />
        <Agenda bulletin={bulletin} />
        <Reminder>
          <ComingSoon>Pengingat rekap absensi menyusul bersama fitur absensi.</ComingSoon>
        </Reminder>
      </div>
    </>
  );
}

function TeachingToday({ bulletin }: { bulletin: BulletinState }) {
  return (
    <Widget navy title="Jadwal Mengajar Hari Ini" icon={CalendarDays} more={<MoreLink href="/m/jadwal" label="Selengkapnya" className={navyLink} />}>
      <TodayLessons bulletin={bulletin} teaching />
    </Widget>
  );
}

function Reminder({ children }: { children: React.ReactNode }) {
  return (
    <Widget title="Pengingat untuk Guru" icon={Bell} iconClass="fill-[#0e2d68] text-[#0e2d68]" className="border-white bg-gradient-to-br from-[#dbe7fd] to-[#cfdefb]">
      {children}
    </Widget>
  );
}
