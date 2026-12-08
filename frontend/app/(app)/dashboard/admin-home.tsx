'use client';

import { Bell, CalendarDays, ChartNoAxesColumnIncreasing, DoorOpen, GraduationCap, History, Megaphone, Trophy, Users } from 'lucide-react';
import Link from 'next/link';
import { useSession } from '@/components/app-shell';
import { type BulletinState, count, formatDate, useBulletin } from '@/components/bulletin';
import { Bars, LineChart } from '@/components/charts';
import { MoreLink, Period, StatCard, StatRow, Timeline, type Tone, Widget } from '@/components/dashboard-ui';
import { dotted, useGateLive } from '@/components/gate-live';
import { Status } from '@/components/ui-kit';
import { useApi } from '@/lib/api';
import { type AuditRow, auditLabel } from '@/lib/audit-labels';
import { branding } from '@/lib/branding';
import type { Demo } from '@/lib/demo';
import type { Achievement } from '@/lib/school';
import type { SchoolClass } from '@/lib/types';
import { WelcomeBanner } from './welcome-banner';

export function AdminHome() {
  const { school, demo } = useSession();
  const name = (school && branding[school.code]?.shortName) ?? school?.name;
  const bulletin = useBulletin();
  return (
    <div className="grid gap-4">
      <WelcomeBanner variant="admin" greeting="Selamat Datang di" name={name} />
      {demo ? <SampleContent demo={demo.admin} bulletin={bulletin} /> : <LiveContent bulletin={bulletin} />}
    </div>
  );
}

const layout = 'grid gap-4 xl:grid-cols-[745fr_542fr]';
const lower = 'grid gap-4 lg:grid-cols-2 xl:gap-7';

type Card = Omit<React.ComponentProps<typeof StatCard>, 'label' | 'icon' | 'tone'>;

function Statistics({ values, bulletin }: { values: Record<'students' | 'classes', Card>; bulletin: BulletinState }) {
  return (
    <StatRow>
      <StatCard label="Jumlah Siswa" icon={Users} filled tone="blue" {...values.students} />
      <StatCard label="Jumlah Kelas" icon={GraduationCap} tone="green" {...values.classes} />
      <StatCard label="Agenda Hari Ini" icon={CalendarDays} tone="orange" href="/agenda" value={count(bulletin, (data) => data.agendaToday)} />
      <StatCard label="Pengumuman" icon={Bell} filled tone="purple" href="/pengumuman" value={count(bulletin, (data) => data.recentAnnouncements)} note="30 hari terakhir" />
    </StatRow>
  );
}

function SampleContent({ demo, bulletin }: { demo: Demo['admin']; bulletin: BulletinState }) {
  return (
    <>
      <Statistics
        bulletin={bulletin}
        values={{
          students: { ...demo.stats.students, href: '/siswa' },
          classes: { ...demo.stats.classes, href: '/kelas' },
        }}
      />
      <div className={layout}>
        <Widget title="Statistik Akademik" icon={ChartNoAxesColumnIncreasing} iconClass="text-navy" action={<Period>{demo.term}</Period>}>
          <LineChart labels={demo.chart.labels} series={demo.chart.series} />
        </Widget>
        <Widget title="Aktivitas Terbaru" icon={History} iconClass="text-navy" more={<MoreLink href="/sekolah" />}>
          <div className="pt-2">
            <Timeline items={demo.activities.map((item) => ({ ...item, id: item.text, tone: item.tone as Tone }))} />
          </div>
        </Widget>
      </div>
      <div className={lower}>
        <LatestAchievement image={demo.achievementImage} />
        <Important bulletin={bulletin} />
      </div>
    </>
  );
}

function LiveContent({ bulletin }: { bulletin: BulletinState }) {
  const summary = useApi<Record<'activeStudents' | 'teachers' | 'guardians' | 'classes', number>>('/school/summary');
  const classes = useApi<SchoolClass[]>('/classes');
  const logs = useApi<AuditRow[]>('/school/audit-logs');
  const active = classes.data?.filter((item) => item.academicYear.isActive) ?? [];
  const recent = logs.data?.filter((row) => !row.action.startsWith('auth.')).slice(0, 4) ?? [];
  const dots: Tone[] = ['blue', 'green', 'orange', 'purple'];

  return (
    <>
      <Status error={summary.error} />
      <Statistics
        bulletin={bulletin}
        values={{
          students: { value: summary.data?.activeStudents ?? '…', note: summary.data && `${summary.data.guardians} wali terdaftar`, href: '/siswa' },
          classes: { value: summary.data?.classes ?? '…', note: summary.data && `${summary.data.teachers} guru`, href: '/kelas' },
        }}
      />
      <GateToday />
      <div className={layout}>
        <Widget title="Siswa per Kelas" icon={ChartNoAxesColumnIncreasing} iconClass="text-navy" more={<MoreLink href="/kelas" label="Data Kelas" />}>
          <Status loading={classes.loading} error={classes.error} empty={classes.data && active.length === 0 ? 'Belum ada kelas di tahun ajaran aktif.' : undefined} />
          {active.length > 0 && <Bars items={active.map((item) => ({ label: item.name, value: item.studentCount }))} />}
        </Widget>
        <Widget title="Aktivitas Terbaru" icon={History} iconClass="text-navy" more={<MoreLink href="/sekolah" />}>
          <Status loading={logs.loading} error={logs.error} empty={logs.data && recent.length === 0 ? 'Belum ada perubahan data.' : undefined} />
          <div className="pt-2">
            <Timeline
              items={recent.map((row, index) => ({
                id: row.id,
                text: auditLabel(row.action),
                time: new Date(row.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }),
                tone: dots[index % dots.length],
              }))}
            />
          </div>
        </Widget>
      </div>
      <div className={lower}>
        <LatestAchievement />
        <Important bulletin={bulletin} />
      </div>
    </>
  );
}

/** Today's attendance from the gate, refreshed every 30 seconds; the monitor page has the live detail. */
function GateToday() {
  const { live, error, loading } = useGateLive(true, 30_000);
  const counts = live?.counts;
  const figures = counts && [
    { label: 'Sudah hadir', value: `${counts.present + counts.late} / ${counts.students}` },
    { label: 'Terlambat', value: counts.late },
    { label: 'Belum tercatat', value: counts.notYet },
    { label: 'Sudah pulang', value: counts.departed },
  ];
  return (
    <Widget
      title="Kehadiran Hari Ini"
      icon={DoorOpen}
      iconClass="text-navy"
      action={live && <span className="text-[0.82rem] whitespace-nowrap text-muted-foreground">pukul {dotted(live.time)}</span>}
      more={<MoreLink href="/m/monitor-gerbang" label="Monitor Gerbang" />}
    >
      <Status loading={loading} error={live ? undefined : error} />
      {figures && (
        <dl className="grid grid-cols-2 gap-3 py-1 sm:grid-cols-4">
          {figures.map((figure) => (
            <div key={figure.label} className="rounded-lg bg-muted/60 px-3 py-2">
              <dt className="text-xs text-muted-foreground">{figure.label}</dt>
              <dd className="text-2xl font-extrabold tabular-nums">{figure.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Widget>
  );
}

/** The newest recorded achievement; `image` is decoration, as achievements cannot carry a picture yet. */
function LatestAchievement({ image }: { image?: string }) {
  const { data, loading, error } = useApi<Achievement[]>('/achievements?limit=1');
  const latest = data?.[0];
  return (
    <Widget title="Prestasi Sekolah" icon={Trophy} iconClass="text-amber-500 fill-amber-400" more={<MoreLink href="/m/prestasi" />} className="relative min-h-[8.7rem] gap-1.5 border-[#f3e3bd] bg-gradient-to-r from-[#fffaf0] to-[#fdf1d6] pt-2.5 pb-2.5">
      <Status loading={loading} error={error} empty={data && !latest ? 'Belum ada prestasi yang dicatat.' : undefined} />
      {latest && (
        <div className="flex items-center gap-4 sm:pr-36">
          {image && (
            // eslint-disable-next-line @next/next/no-img-element -- local sample artwork
            <img src={image} alt="" className="h-[5.1rem] w-[8.3rem] shrink-0 rounded-lg object-cover" />
          )}
          <div className="min-w-0">
            <p className="line-clamp-2 max-w-[17rem] text-[1.05rem] leading-snug font-bold break-words">{latest.title}</p>
            <p className="mt-1 flex items-center gap-1.5 text-[0.8rem]">
              <CalendarDays aria-hidden className="size-4" /> {latest.holder} | {formatDate(latest.date, { month: 'short', year: 'numeric' })}
            </p>
          </div>
          <Laurel />
        </div>
      )}
    </Widget>
  );
}

/** The newest announcement marked as important. */
function Important({ bulletin }: { bulletin: BulletinState }) {
  const text = bulletin.data ? (bulletin.data.important?.body ?? 'Belum ada pengumuman penting.') : (bulletin.error ?? 'Memuat...');
  return (
    <section className="relative flex min-h-[8.7rem] items-center gap-6 rounded-xl bg-gradient-to-br from-[#0d3174] to-[#081f52] px-6 py-4 text-white shadow-sm">
      <Megaphone aria-hidden className="size-14 shrink-0 -rotate-12 fill-gold text-gold" />
      <div className="flex min-w-0 flex-col">
        <h2 className="text-[1.2rem] font-bold text-gold">Informasi Penting!</h2>
        <p className="line-clamp-3 max-w-[22rem] text-[0.92rem] leading-snug break-words whitespace-pre-line">{text}</p>
        <Link href="/pengumuman" className="mt-2 shrink-0 self-start rounded-full bg-gold px-5 py-1.5 text-[0.82rem] font-bold whitespace-nowrap text-navy hover:brightness-95 sm:absolute sm:top-1/2 sm:right-5 sm:mt-0 sm:-translate-y-1/2">
          Lihat Detail →
        </Link>
      </div>
    </section>
  );
}

function Laurel() {
  const leaves = [0, 1, 2, 3, 4, 5, 6].map((index) => {
    const angle = ((205 - index * 20) * Math.PI) / 180;
    return { x: 60 + 42 * Math.cos(angle), y: 52 - 42 * Math.sin(angle), turn: index * 20 - 25 };
  });
  return (
    <svg aria-hidden viewBox="0 0 120 112" className="absolute top-1/2 right-7 hidden h-[6.9rem] w-[7.4rem] -translate-y-1/2 text-[#e3b449] sm:block">
      {[false, true].map((mirrored) => (
        <g key={String(mirrored)} transform={mirrored ? 'translate(120 0) scale(-1 1)' : undefined} fill="currentColor">
          <path d="M55 100 C 22 96, 8 66, 24 22" fill="none" stroke="currentColor" strokeWidth="2.5" />
          {leaves.map((leaf) => (
            <g key={leaf.turn} transform={`translate(${leaf.x.toFixed(1)} ${leaf.y.toFixed(1)}) rotate(${leaf.turn})`}>
              <ellipse cx="-5" cy="-3" rx="3.5" ry="8" transform="rotate(-38)" />
              <ellipse cx="5" cy="-3" rx="3" ry="6.5" transform="rotate(38)" />
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}
