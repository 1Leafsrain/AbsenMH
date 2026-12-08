'use client';

import { useEffect, useState } from 'react';
import { useSession } from '@/components/app-shell';
import { dotted, longDate } from '@/components/gate-live';
import { PageTitle, Panel, Status } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';
import { type AttendanceSource, type AttendanceStatus, sourceText, statusText } from '@/lib/attendance';
import { cn } from '@/lib/utils';

/** Lessons open and close on the minute, so the list is fetched again every minute while the page is open. */
const REFRESH_MS = 60_000;

type LessonState = 'UPCOMING' | 'OPEN' | 'CLOSED';
interface CheckInDay {
  enabled: boolean;
  date: string;
  time: string;
  className: string | null;
  /** Today's daily mark, from the gate or the homeroom teacher. Lesson check-in needs it present and not gone home. */
  arrival: { status: AttendanceStatus; source: AttendanceSource; time: string | null; leftTime: string | null } | null;
  /** Why no lesson can be checked into today, when that holds for all of them. */
  blocked: string | null;
  lessons: {
    id: string;
    subject: string;
    teacher: string;
    startTime: string;
    endTime: string;
    room: string | null;
    state: LessonState;
    mark: { status: AttendanceStatus; source: AttendanceSource; time: string | null } | null;
  }[];
}

const stateText: Record<LessonState, string> = { UPCOMING: 'Belum dibuka', OPEN: 'Sedang berlangsung', CLOSED: 'Selesai' };
const statusTone: Record<AttendanceStatus, string> = {
  PRESENT: 'text-emerald-700',
  LATE: 'text-amber-700',
  SICK: 'text-sky-700',
  EXCUSED: 'text-sky-700',
  ABSENT: 'text-red-700',
};

export default function LessonCheckIn() {
  const student = useSession().me.membership?.role === 'STUDENT';
  if (!student) return <Status error="Halaman ini untuk siswa." />;
  return <CheckInList />;
}

function CheckInList() {
  const { data, error, loading, reload } = useApi<CheckInDay>('/attendance/check-in');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; failed?: boolean }>();

  useEffect(() => {
    const timer = setInterval(reload, REFRESH_MS);
    return () => clearInterval(timer);
  }, [reload]);

  async function checkIn(lesson: CheckInDay['lessons'][number]) {
    setBusy(lesson.id);
    setMessage(undefined);
    try {
      const { data: result } = await api<{ recorded: boolean; status: AttendanceStatus; source: AttendanceSource }>('/attendance/check-in', {
        method: 'POST',
        body: { lessonId: lesson.id },
      });
      setMessage({
        text: result.recorded
          ? `Absen ${lesson.subject} tercatat: ${statusText[result.status]}.`
          : `Absensi ${lesson.subject} sudah tercatat sebelumnya: ${statusText[result.status]} (${sourceText[result.source].toLowerCase()}).`,
      });
    } catch (failure) {
      setMessage({ text: (failure as Error).message, failed: true });
    } finally {
      setBusy(null);
      reload();
    }
  }

  return (
    <>
      <PageTitle
        title="Absen Kelas"
        description="Absen untuk pelajaran yang sedang berlangsung. Tempelkan kartu di gerbang dulu; tombol Absen muncul mulai 10 menit sebelum pelajaran dimulai sampai pelajaran selesai. Guru pengajar tetap bisa mengubah absensi Anda."
      />
      <Status loading={loading} error={data ? undefined : error} />
      {data && (
        <>
          <p className="text-sm font-semibold">
            {longDate(data.date)} · pukul {dotted(data.time)}
            {data.className && <span className="font-normal text-muted-foreground"> · Kelas {data.className}</span>}
          </p>
          {data.enabled && data.arrival && (
            <p className="text-sm">
              Masuk sekolah: <span className={cn('font-semibold', statusTone[data.arrival.status])}>{statusText[data.arrival.status]}</span>
              <span className="text-muted-foreground">
                {' '}
                · {data.arrival.source === 'MANUAL' ? 'dicatat wali kelas' : `${sourceText[data.arrival.source].toLowerCase()}${data.arrival.time ? ` pukul ${dotted(data.arrival.time)}` : ''}`}
                {data.arrival.leftTime && ` · pulang pukul ${dotted(data.arrival.leftTime)}`}
              </span>
            </p>
          )}
          {data.blocked && <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">{data.blocked}</p>}
          {message && <p role={message.failed ? 'alert' : 'status'} className={message.failed ? 'text-sm text-destructive' : 'text-sm font-medium text-green-800'}>{message.text}</p>}
          <Panel title="Pelajaran hari ini">
            {data.lessons.length === 0 ? (
              <Status empty="Tidak ada pelajaran di jadwal kelas Anda hari ini." />
            ) : (
              <ul className="grid divide-y">
                {data.lessons.map((lesson) => {
                  const canCheckIn = !data.blocked && lesson.state === 'OPEN' && !lesson.mark;
                  return (
                    <li key={lesson.id} className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 py-3', lesson.state === 'OPEN' && 'rounded-lg bg-primary/5 px-2')}>
                      <div className="mr-auto min-w-48">
                        <p className="font-semibold">
                          {lesson.subject}{' '}
                          <Badge variant={lesson.state === 'OPEN' ? 'default' : 'outline'} className="ml-1 align-middle">
                            {stateText[lesson.state]}
                          </Badge>
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {dotted(lesson.startTime)}–{dotted(lesson.endTime)} · {lesson.teacher}
                          {lesson.room && ` · ${lesson.room}`}
                        </p>
                      </div>
                      {lesson.mark ? (
                        <p className="text-right text-sm">
                          <span className={cn('font-semibold', statusTone[lesson.mark.status])}>{statusText[lesson.mark.status]}</span>
                          <span className="block text-xs text-muted-foreground">
                            {sourceText[lesson.mark.source]}
                            {lesson.mark.time && ` · ${dotted(lesson.mark.time)}`}
                          </span>
                        </p>
                      ) : canCheckIn ? (
                        <Button onClick={() => checkIn(lesson)} disabled={busy !== null}>
                          {busy === lesson.id ? 'Mencatat...' : 'Absen'}
                        </Button>
                      ) : (
                        <p className="text-sm text-muted-foreground">Belum tercatat</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </>
      )}
    </>
  );
}
