'use client';

import {
  Bell,
  BookOpen,
  Briefcase,
  CalendarCheck,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  ChevronRight,
  FileCheck,
  Fingerprint,
  GraduationCap,
  Headphones,
  IdCard,
  Megaphone,
  NotebookPen,
  ShoppingBasket,
  Trophy,
  UserRound,
  Users,
  Vote,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { OwnAttendance } from '@/components/attendance-widgets';
import { type BulletinState, count, PostedOn, Thumbnail, UpcomingAgenda, useBulletin } from '@/components/bulletin';
import { MoreLink, Period, QuickAccess, StatCard, StatRow, Widget } from '@/components/dashboard-ui';
import { StudentSummary } from '@/components/student-card';
import { TodayLessons } from '@/components/today-lessons';
import { Status } from '@/components/ui-kit';
import { fileUrl, useApi } from '@/lib/api';
import type { Demo } from '@/lib/demo';
import type { Notice } from '@/lib/school';
import { statusLabel, type Student } from '@/lib/types';
import { WelcomeBanner } from './welcome-banner';

const upper = 'grid gap-3.5 xl:grid-cols-[426fr_392fr_473fr]';
const middle = 'grid gap-3.5 xl:grid-cols-[426fr_511fr_355fr]';

const shortcuts = [
  { label: 'Absensi Siswa', icon: Fingerprint, href: '/m/absensi' },
  { label: 'Ujian Digital', icon: FileCheck, href: '/m/ujian' },
  { label: 'Jadwal Mengajar', icon: CalendarDays, href: '/m/jadwal' },
  { label: 'E-Perpus', icon: BookOpen, href: '/m/e-perpus' },
  { label: 'E-Kantin', icon: ShoppingBasket, href: '/m/e-kantin' },
  { label: 'Nilai Akademik', icon: ChartNoAxesColumnIncreasing, href: '/m/nilai' },
  { label: 'Voting Digital', icon: Vote, href: '/m/pemilihan' },
  { label: 'Materi & Tugas', icon: NotebookPen, href: '/m/materi' },
  { label: 'Prestasi', icon: Trophy, href: '/m/prestasi' },
  { label: 'Konseling BK', icon: Headphones, href: '/m/konseling' },
];

export function StudentHome() {
  const { student, demo } = useSession();
  const bulletin = useBulletin();
  if (!student) return <Status error="Data siswa tidak ditemukan." />;
  return (
    <div className="grid gap-4">
      <WelcomeBanner variant="student" />
      {demo ? <SampleContent student={student} demo={demo.student} bulletin={bulletin} /> : <LiveContent student={student} bulletin={bulletin} />}
    </div>
  );
}

function BulletinCards({ bulletin }: { bulletin: BulletinState }) {
  return (
    <>
      <StatCard label="Agenda Hari Ini" icon={CalendarDays} tone="orange" href="/agenda" value={count(bulletin, (data) => data.agendaToday)} />
      <StatCard label="Pengumuman" icon={Bell} filled tone="purple" href="/pengumuman" value={count(bulletin, (data) => data.recentAnnouncements)} note="30 hari terakhir" />
    </>
  );
}

/** The newest announcements, one at a time. */
function LatestNews({ bulletin, images }: { bulletin: BulletinState; images?: string[] }) {
  const [selected, setSelected] = useState(0);
  const items = bulletin.data?.announcements ?? [];
  const index = selected < items.length ? selected : 0;
  const current = items[index];
  return (
    <Widget title="Informasi Terbaru" icon={Megaphone} more={<MoreLink href="/pengumuman" />}>
      <Status loading={bulletin.loading} error={bulletin.error} empty={bulletin.data && !current ? 'Belum ada pengumuman.' : undefined} />
      {current && (
        <div className="flex flex-1 flex-col items-start gap-3 sm:flex-row sm:gap-4">
          <Thumbnail image={images?.[index]} className="h-40 w-full sm:h-[7.75rem] sm:w-[10.75rem]" />
          <div className="min-w-0 pt-1">
            <p className="line-clamp-2 text-[0.85rem] leading-snug font-bold break-words">{current.title}</p>
            <p className="mt-1.5 line-clamp-3 text-[0.76rem] leading-normal break-words">{current.body}</p>
            <PostedOn at={current.createdAt} className="mt-2 text-[0.76rem]" />
          </div>
        </div>
      )}
      {items.length > 1 && (
        <div className="flex justify-center gap-1 pt-1">
          {items.map((item, position) => (
            <button key={item.id} type="button" aria-label={`Pengumuman ${position + 1}`} aria-current={position === index || undefined} className="p-0.5" onClick={() => setSelected(position)}>
              <span className={`block size-2.5 rounded-full ${position === index ? 'bg-[#1257d6]' : 'bg-[#cfdaf0]'}`} />
            </button>
          ))}
        </div>
      )}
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

function Shortcuts() {
  return (
    <Widget title="Akses Cepat" icon={Zap} iconClass="fill-amber-400 text-amber-500">
      <QuickAccess columns={5} items={shortcuts} />
    </Widget>
  );
}

function AttendanceWidget() {
  return (
    <Widget title="Ringkasan Kehadiran" icon={CalendarCheck} action={<Period>Bulan Ini</Period>}>
      <OwnAttendance />
    </Widget>
  );
}

function Notification() {
  const { data, loading, error } = useApi<Notice[]>('/notifications');
  const text = data ? (data[0]?.title ?? 'Belum ada notifikasi.') : loading ? 'Memuat...' : error;
  return (
    <Link href="/m/notifikasi" className="flex min-h-[2.6rem] flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-white bg-[#dfe8fb] px-5 py-1.5 text-[0.85rem] shadow-sm hover:ring-2 hover:ring-ring">
      <Bell aria-hidden className="size-6 fill-[#1257d6] text-[#1257d6]" />
      <h2 className="mr-4 text-[0.92rem] font-bold">Notifikasi</h2>
      <span aria-hidden className="size-1.5 rotate-45 bg-[#1257d6] max-sm:hidden" />
      <p className="mr-auto min-w-0 font-medium break-words">{text}</p>
      <p className="flex items-center gap-3 text-[0.8rem] text-muted-foreground">
        {data && data.length > 1 && `${data.length - 1} lainnya`}
        <ChevronRight aria-hidden className="size-5 text-[#1257d6]" strokeWidth={3} />
      </p>
    </Link>
  );
}

function SampleContent({ student, demo, bulletin }: { student: Student; demo: Demo['student']; bulletin: BulletinState }) {
  const details = [
    { icon: IdCard, text: `NIS : ${student.studentNumber}` },
    { icon: Briefcase, text: `Kelas : ${student.currentClass?.name ?? '-'}` },
    { icon: Users, text: `Jurusan : ${student.currentClass?.major?.name ?? demo.major}` },
  ];
  return (
    <>
      <StatRow>
        <StatCard label="Jumlah Siswa" icon={Users} filled tone="blue" {...demo.stats.students} />
        <StatCard label="Kelas Aktif" icon={GraduationCap} tone="green" {...demo.stats.classes} />
        <BulletinCards bulletin={bulletin} />
      </StatRow>
      <div className={upper}>
        <Widget
          title="Profil Siswa"
          icon={UserRound}
          iconClass="fill-[#1550b0] text-[#1550b0]"
          more={<MoreLink href="/profil" label="Lihat Detail" className="rounded-full bg-[#e0eafd] px-3.5 py-1" />}
        >
          <div className="flex flex-1 items-center gap-4 px-1">
            {/* eslint-disable-next-line @next/next/no-img-element -- local sample artwork */}
            <img src={student.photoFileId ? fileUrl(student.photoFileId) : demo.photo} alt="" className="h-[8.25rem] w-[7.9rem] shrink-0 rounded-lg object-cover" />
            <div className="min-w-0">
              <p className="truncate text-[1.2rem] font-bold">{student.fullName}</p>
              <ul className="mt-2 grid gap-2.5 text-[0.75rem] font-medium">
                {details.map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-center gap-2.5">
                    <Icon aria-hidden className="size-4 shrink-0" strokeWidth={2.4} /> {text}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Widget>
        <AttendanceWidget />
        <Widget title="Jadwal Pelajaran Hari Ini" icon={CalendarDays} more={<MoreLink href="/m/jadwal" />}>
          <TodayLessons bulletin={bulletin} />
        </Widget>
      </div>
      <div className={middle}>
        <LatestNews bulletin={bulletin} images={demo.newsImages} />
        <Shortcuts />
        <Agenda bulletin={bulletin} />
      </div>
      <Notification />
    </>
  );
}

function LiveContent({ student, bulletin }: { student: Student; bulletin: BulletinState }) {
  return (
    <>
      <StatRow>
        <StatCard label="Kelas" value={student.currentClass?.name ?? '-'} icon={GraduationCap} tone="blue" href="/profil" />
        <StatCard label="Status Siswa" value={statusLabel[student.status]} icon={UserRound} filled tone="green" href="/profil" />
        <BulletinCards bulletin={bulletin} />
      </StatRow>
      <div className={upper}>
        <Widget title="Profil Siswa" icon={UserRound} more={<MoreLink href="/profil" label="Lihat Detail" />}>
          <StudentSummary student={student} />
        </Widget>
        <AttendanceWidget />
        <Widget
          title="Jadwal Pelajaran Hari Ini"
          icon={CalendarDays}
          more={
            <span className="flex gap-4">
              <MoreLink href="/m/absen-kelas" label="Absen Kelas" />
              <MoreLink href="/m/jadwal" />
            </span>
          }
        >
          <TodayLessons bulletin={bulletin} />
        </Widget>
      </div>
      <div className={middle}>
        <LatestNews bulletin={bulletin} />
        <Shortcuts />
        <Agenda bulletin={bulletin} />
      </div>
      <Notification />
    </>
  );
}
