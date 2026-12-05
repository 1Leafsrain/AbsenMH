'use client';

// Dashboard blocks fed by this month's daily attendance.
import { Clock, ClipboardList } from 'lucide-react';
import Link from 'next/link';
import { Bars, Donut } from '@/components/charts';
import { Status } from '@/components/ui-kit';
import { useApi } from '@/lib/api';
import { type AttendanceSummary, donutParts, percent, statusText } from '@/lib/attendance';

export const useAttendance = () => useApi<AttendanceSummary>('/attendance/summary');
type Summary = ReturnType<typeof useAttendance>;

const none = 'Belum ada absensi bulan ini.';

/** The student's own month. */
export function OwnAttendance() {
  const { data, loading, error } = useAttendance();
  const own = data?.students[0];
  return (
    <div className="grid flex-1 content-center">
      <Status loading={loading} error={error} empty={data && !own?.total ? none : undefined} />
      {!!own?.total && <Donut parts={donutParts(own.counts)} headline={percent(own.rate)} caption="Hadir" />}
    </div>
  );
}

export function ChildrenAttendance() {
  const { data, loading, error } = useAttendance();
  return (
    <>
      <Status loading={loading} error={error} empty={data?.students.length === 0 ? 'Belum ada data yang terhubung.' : undefined} />
      <ul className="grid gap-2 text-sm">
        {data?.students.map((child) => (
          <li key={child.id}>
            <b>{child.fullName}</b>
            <p>
              {child.total
                ? `Hadir ${percent(child.rate)} · ${statusText.SICK} ${child.counts.SICK} · ${statusText.EXCUSED} ${child.counts.EXCUSED} · ${statusText.ABSENT} ${child.counts.ABSENT}`
                : none}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Attendance rate of each homeroom class that has a roll call this month. */
export function ClassAttendance({ summary }: { summary: Summary }) {
  const items = summary.data?.classes.filter((item) => item.rate !== null).map((item) => ({ label: item.name, value: item.rate! })) ?? [];
  return (
    <>
      <Status
        loading={summary.loading}
        error={summary.error}
        empty={summary.data && items.length === 0 ? (summary.data.classes.length ? none : 'Belum ada kelas perwalian.') : undefined}
      />
      {items.length > 0 && <Bars items={items} max={100} suffix="%" />}
    </>
  );
}

export function RollReminder({ summary }: { summary: Summary }) {
  const classes = summary.data?.classes ?? [];
  const waiting = classes.filter((item) => !item.takenToday).map((item) => item.name);
  const text = !summary.data
    ? (summary.error ?? 'Memuat...')
    : classes.length === 0
      ? 'Absensi per mata pelajaran diisi dari menu Absensi.'
      : waiting.length
        ? `Absensi hari ini belum diisi: ${waiting.join(', ')}.`
        : 'Absensi harian hari ini sudah diisi.';
  return (
    <div className="flex flex-1 items-center gap-6 px-3">
      <span aria-hidden className="relative shrink-0 text-[#0e2d68]">
        <ClipboardList className="size-28 fill-white" strokeWidth={1.6} />
        <Clock className="absolute -right-3 -bottom-1 size-14 rounded-full fill-white" strokeWidth={2} />
      </span>
      <div className="grid justify-items-start gap-4">
        <p className="max-w-[12rem] text-[0.98rem] leading-snug font-bold">{text}</p>
        <Link href="/m/absensi" className="rounded-full bg-[#0b2457] px-8 py-2 text-[0.8rem] font-semibold whitespace-nowrap text-white hover:bg-[#143a85]">
          Isi Absensi →
        </Link>
      </div>
    </div>
  );
}
