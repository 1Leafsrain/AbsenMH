'use client';

import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { TEACHER_ATTENDANCE } from '@/lib/features';
import { formatDate } from '@/components/bulletin';
import { Field, PageTitle, Panel, Select, Status } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, useApi } from '@/lib/api';
import { type AttendanceStatus, percent, STATUSES, statusText, type Tally } from '@/lib/attendance';

interface Entry {
  status: AttendanceStatus;
  checkInAt: string | null;
  checkOutAt: string | null;
  note: string | null;
  source: 'MANUAL' | 'RFID' | 'FACE';
}
interface Sheet {
  date: string;
  teachers: { teacherId: string; fullName: string; employeeNumber: string; record: Entry | null }[];
}
interface Mine {
  from: string;
  to: string;
  summary: Tally;
  days: (Entry & { date: string })[];
}
interface Recap {
  from: string;
  to: string;
  teachers: ({ teacherId: string; fullName: string; employeeNumber: string } & Tally)[];
}

const sourceText = { MANUAL: 'Diisi admin', RFID: 'Kartu RFID', FACE: 'Face ID' };
const clock = (value: string | null) => (value ? new Date(value).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-');
const todayLocal = () => new Intl.DateTimeFormat('en-CA').format(new Date());

export default function TeacherAttendance() {
  const role = useSession().me.membership?.role;
  if (!TEACHER_ATTENDANCE) return <Status error="Absensi guru tidak dipakai: kehadiran guru dicatat di sistem kedinasan." />;
  if (role === 'SCHOOL_ADMIN') return <AdminSheet />;
  if (role === 'TEACHER') return <OwnDays />;
  return <Status error="Halaman ini untuk admin sekolah dan guru." />;
}

function AdminSheet() {
  const [date, setDate] = useState(todayLocal);
  const sheet = useApi<Sheet>(`/teacher-attendance/day?date=${date}`);
  // Changes are kept until saved; a teacher left untouched is not sent.
  const [edits, setEdits] = useState<Record<string, { status: AttendanceStatus; note: string }>>({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [period, setPeriod] = useState({ from: date.slice(0, 8) + '01', to: date });
  const recap = useApi<Recap>(`/teacher-attendance/recap?from=${period.from}&to=${period.to}`);

  async function save() {
    setError('');
    setMessage('');
    const entries = Object.entries(edits).map(([teacherId, edit]) => ({ teacherId, status: edit.status, ...(edit.note ? { note: edit.note } : {}) }));
    try {
      const { data } = await api<{ added: number; changed: number }>('/teacher-attendance', { method: 'PUT', body: { date, entries } });
      setMessage(`Tersimpan: ${data.added} baru, ${data.changed} diubah.`);
      setEdits({});
      sheet.reload();
      recap.reload();
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  return (
    <>
      <PageTitle title="Absensi Guru" description="Admin mengisi absensi guru. Guru yang mengetukkan kartu di perangkat tercatat otomatis, dan admin dapat mengoreksinya." />
      <div className="w-56">
        <Field
          label="Tanggal"
          type="date"
          value={date}
          max={todayLocal()}
          onChange={(event) => {
            if (!event.target.value) return;
            setDate(event.target.value);
            setEdits({});
          }}
        />
      </div>
      <Status loading={sheet.loading} error={sheet.error} empty={sheet.data?.teachers.length === 0 ? 'Belum ada guru.' : undefined} />
      <Panel title={`Daftar hadir ${sheet.data ? formatDate(sheet.data.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : ''}`}>
        <ul className="grid gap-2 text-sm">
          {sheet.data?.teachers.map((teacher) => {
            const edit = edits[teacher.teacherId];
            const status = edit?.status ?? teacher.record?.status ?? '';
            return (
              <li key={teacher.teacherId} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border p-3">
                <span className="min-w-44 flex-1">
                  <b>{teacher.fullName}</b> <span className="text-muted-foreground">{teacher.employeeNumber}</span>
                  {teacher.record && (
                    <>
                      <br />
                      <span className="text-xs text-muted-foreground">
                        {sourceText[teacher.record.source]} · masuk {clock(teacher.record.checkInAt)} · pulang {clock(teacher.record.checkOutAt)}
                      </span>
                    </>
                  )}
                </span>
                <div className="w-36">
                  <Select
                    label="Status"
                    value={status}
                    onChange={(event) =>
                      setEdits({ ...edits, [teacher.teacherId]: { status: event.target.value as AttendanceStatus, note: edit?.note ?? teacher.record?.note ?? '' } })
                    }
                  >
                    {!status && <option value="">Belum diisi</option>}
                    {STATUSES.map((value) => <option key={value} value={value}>{statusText[value]}</option>)}
                  </Select>
                </div>
                <Input
                  aria-label={`Catatan ${teacher.fullName}`}
                  placeholder="Catatan (opsional)"
                  maxLength={200}
                  className="max-w-56"
                  disabled={!status}
                  value={edit?.note ?? teacher.record?.note ?? ''}
                  onChange={(event) => status && setEdits({ ...edits, [teacher.teacherId]: { status: status as AttendanceStatus, note: event.target.value } })}
                />
              </li>
            );
          })}
        </ul>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button type="button" disabled={Object.keys(edits).length === 0} onClick={save}>Simpan absensi ({Object.keys(edits).length})</Button>
          {message && <span role="status" className="text-sm font-semibold text-green-700">{message}</span>}
          {error && <span role="alert" className="text-sm text-destructive">{error}</span>}
        </div>
      </Panel>

      <Panel title="Rekap per guru">
        <div className="mb-3 flex flex-wrap gap-3">
          <Field label="Dari" type="date" value={period.from} onChange={(event) => event.target.value && setPeriod({ ...period, from: event.target.value })} />
          <Field label="Sampai" type="date" value={period.to} onChange={(event) => event.target.value && setPeriod({ ...period, to: event.target.value })} />
        </div>
        <Status loading={recap.loading} error={recap.error} />
        <ul className="grid gap-1 text-sm">
          {recap.data?.teachers.map((teacher) => (
            <li key={teacher.teacherId} className="flex flex-wrap items-center gap-x-4 rounded-md border px-3 py-1.5">
              <span className="min-w-44 flex-1">{teacher.fullName}</span>
              {STATUSES.map((value) => <span key={value}>{statusText[value]} <b>{teacher.counts[value]}</b></span>)}
              <Badge variant="secondary">Kehadiran {percent(teacher.rate)}</Badge>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

function OwnDays() {
  const mine = useApi<Mine>('/teacher-attendance/mine');
  return (
    <>
      <PageTitle title="Absensi Saya" description="Absensi Anda 30 hari terakhir. Diisi admin atau lewat ketukan kartu; jika ada yang keliru, hubungi admin sekolah." />
      <Status loading={mine.loading} error={mine.error} empty={mine.data?.days.length === 0 ? 'Belum ada catatan.' : undefined} />
      {mine.data && (
        <p className="flex flex-wrap gap-4 text-sm">
          {STATUSES.map((value) => <span key={value}>{statusText[value]} <b>{mine.data!.summary.counts[value]}</b></span>)}
          <Badge variant="secondary">Kehadiran {percent(mine.data.summary.rate)}</Badge>
        </p>
      )}
      <ul className="grid gap-2 text-sm">
        {mine.data?.days.map((day) => (
          <li key={day.date} className="flex flex-wrap items-center gap-x-4 rounded-lg border bg-card p-3">
            <span className="min-w-40">{formatDate(day.date, { weekday: 'long', day: 'numeric', month: 'short' })}</span>
            <Badge>{statusText[day.status]}</Badge>
            <span className="text-muted-foreground">masuk {clock(day.checkInAt)} · pulang {clock(day.checkOutAt)} · {sourceText[day.source]}</span>
            {day.note && <span>{day.note}</span>}
          </li>
        ))}
      </ul>
    </>
  );
}
