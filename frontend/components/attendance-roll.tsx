'use client';

// The roll call a teacher ticks by hand, for the whole day or for one subject.
import Link from 'next/link';
import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { formatDate } from '@/components/bulletin';
import { GuardianContacts } from '@/components/guardian-contacts';
import { Field, Panel, Select, Status } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, useApi } from '@/lib/api';
import { type AttendanceStatus, type ClassChoices, type Roll, sourceText, STATUSES, statusText } from '@/lib/attendance';
import type { Guardian } from '@/lib/types';

const DAILY = 'daily';

export function RollCall() {
  const choices = useApi<ClassChoices>('/attendance/classes');
  const [classChoice, setClass] = useState('');
  const [subjectChoice, setSubject] = useState('');
  const [dateChoice, setDate] = useState('');
  const classes = choices.data?.classes.filter((item) => item.active && (item.daily || item.subjects.length)) ?? [];
  // Open on a class whose roll the caller can actually tick.
  const preferred = classes.find((item) => item.daily) ?? classes[0];
  const current = classes.find((item) => item.id === classChoice) ?? preferred;
  const kinds = current
    ? [
        ...(current.daily ? [{ value: DAILY, label: 'Harian' }] : []),
        ...current.subjects.map((item) => ({ value: item.id, label: `${item.name}${item.canRecord ? '' : ' (lihat saja)'}` })),
      ]
    : [];
  const kind = kinds.some((item) => item.value === subjectChoice) ? subjectChoice : (kinds[0]?.value ?? '');
  const date = dateChoice || choices.data?.today || '';
  const path = current && kind && date
    ? `/attendance/roll?classId=${current.id}&date=${date}${kind === DAILY ? '' : `&subjectId=${kind}`}`
    : null;
  const roll = useApi<Roll>(path);

  return (
    <>
      <Status
        loading={choices.loading}
        error={choices.error}
        empty={choices.data && classes.length === 0 ? 'Belum ada kelas perwalian atau jadwal mengajar untuk Anda di tahun ajaran aktif.' : undefined}
      />
      {current && (
        <div className="grid gap-3 sm:max-w-3xl sm:grid-cols-3">
          <Select label="Kelas" value={current.id} onChange={(event) => setClass(event.target.value)}>
            {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </Select>
          <Select label="Absensi" value={kind} onChange={(event) => setSubject(event.target.value)}>
            {kinds.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </Select>
          <Field label="Tanggal" type="date" value={date} max={choices.data?.today} onChange={(event) => setDate(event.target.value)} />
        </div>
      )}
      {path && <Status loading={roll.loading} error={roll.error} empty={roll.data?.students.length === 0 ? 'Tidak ada siswa di kelas ini pada tanggal tersebut.' : undefined} />}
      {path && !!roll.data?.students.length && (
        <RollForm key={path} roll={roll.data} classId={current!.id} subjectId={kind === DAILY ? undefined : kind} onSaved={roll.reload} />
      )}
    </>
  );
}

type Draft = Record<string, { status?: AttendanceStatus; note: string }>;

function RollForm({ roll, classId, subjectId, onSaved }: { roll: Roll; classId: string; subjectId?: string; onSaved: () => void }) {
  const [draft, setDraft] = useState<Draft>(() =>
    Object.fromEntries(
      roll.students.map((student) => [
        student.studentId,
        // An approved notice is filled in beforehand; the teacher still saves it.
        { status: student.status ?? (student.leave?.status === 'APPROVED' ? student.leave.kind : undefined), note: student.note ?? '' },
      ]),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; failed?: boolean }>();
  const readOnly = !!roll.readOnlyReason;
  const ticked = roll.students.filter((student) => draft[student.studentId]?.status);
  const change = (studentId: string, next: Partial<Draft[string]>) => {
    setMessage(undefined);
    setDraft((before) => ({ ...before, [studentId]: { ...before[studentId], ...next } }));
  };

  async function save() {
    setBusy(true);
    setMessage(undefined);
    try {
      const entries = ticked.map((student) => {
        const { status, note } = draft[student.studentId];
        return { studentId: student.studentId, status, note: note.trim() || undefined };
      });
      await api('/attendance/roll', { method: 'PUT', body: { classId, date: roll.date, subjectId, entries } });
      const left = roll.students.length - ticked.length;
      setMessage({ text: left ? `Tersimpan. ${left} siswa belum dicentang.` : 'Absensi tersimpan.' });
      onSaved();
    } catch (failure) {
      setMessage({ text: (failure as Error).message, failed: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title={`${roll.className} · ${roll.subject ?? 'Absensi harian'} · ${formatDate(roll.date)}`}>
      <div className="grid gap-3">
        {roll.readOnlyReason && <p className="text-sm font-medium text-amber-800">{roll.readOnlyReason}</p>}
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="mr-auto text-muted-foreground">
            {roll.recorded ? 'Sudah pernah disimpan.' : 'Belum disimpan.'} {ticked.length} dari {roll.students.length} siswa dicentang.
          </span>
          {!readOnly && ticked.length < roll.students.length && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setMessage(undefined);
                setDraft((before) => Object.fromEntries(Object.entries(before).map(([key, value]) => [key, { ...value, status: value.status ?? 'PRESENT' }])));
              }}
            >
              Tandai sisanya hadir
            </Button>
          )}
        </div>
        <ul className="grid divide-y">
          {roll.students.map((student, index) => {
            const entry = draft[student.studentId] ?? { note: '' };
            const missing = student.status && student.status !== 'PRESENT';
            return (
              <li key={student.studentId} className="grid gap-2 py-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <p className="mr-auto min-w-40 text-sm">
                    <span className="font-semibold">{index + 1}. {student.fullName}</span>
                    <span className="text-muted-foreground"> · {student.studentNumber}</span>
                    {student.source && student.source !== 'MANUAL' && (
                      <span className="ml-2 rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                        {sourceText[student.source]}
                        {student.arrivedTime ? ` ${student.arrivedTime.replace(':', '.')}` : ''}
                      </span>
                    )}
                    {student.leave && (
                      <Link href="/m/izin" className="ml-2 text-xs font-semibold text-primary hover:underline">
                        {student.leave.status === 'APPROVED' ? `Pengajuan ${statusText[student.leave.kind].toLowerCase()} disetujui` : `Pengajuan ${statusText[student.leave.kind].toLowerCase()} menunggu`}
                      </Link>
                    )}
                  </p>
                  <fieldset className="flex flex-wrap gap-1" disabled={readOnly}>
                    <legend className="sr-only">Kehadiran {student.fullName}</legend>
                    {STATUSES.map((status) => (
                      <label key={status} className="cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-disabled:cursor-default has-focus-visible:ring-2 has-focus-visible:ring-ring">
                        <input
                          type="radio"
                          name={`status-${student.studentId}`}
                          className="sr-only"
                          checked={entry.status === status}
                          onChange={() => change(student.studentId, { status })}
                        />
                        {statusText[status]}
                      </label>
                    ))}
                  </fieldset>
                </div>
                {entry.status && entry.status !== 'PRESENT' && (
                  <Input
                    aria-label={`Catatan untuk ${student.fullName}`}
                    placeholder="Catatan (opsional, terbaca oleh siswa dan wali)"
                    maxLength={200}
                    disabled={readOnly}
                    value={entry.note}
                    onChange={(event) => change(student.studentId, { note: event.target.value })}
                  />
                )}
                {missing && roll.canContactGuardians && (
                  <ContactGuardians studentId={student.studentId} name={student.fullName} status={student.status!} date={roll.date} subject={roll.subject} />
                )}
              </li>
            );
          })}
        </ul>
        {!readOnly && (
          <Button type="button" className="w-fit" disabled={busy || ticked.length === 0} onClick={save}>
            {busy ? 'Menyimpan...' : 'Simpan absensi'}
          </Button>
        )}
        {message && <p role={message.failed ? 'alert' : 'status'} className={message.failed ? 'text-sm text-destructive' : 'text-sm font-medium text-green-800'}>{message.text}</p>}
      </div>
    </Panel>
  );
}

/**
 * Opens WhatsApp with a prepared message; the teacher reads it and sends it. The text names the child
 * and the attendance status, so it travels in the link to WhatsApp once the teacher presses it.
 */
function ContactGuardians({ studentId, name, status, date, subject }: { studentId: string; name: string; status: AttendanceStatus; date: string; subject: string | null }) {
  const { school } = useSession();
  const [open, setOpen] = useState(false);
  const guardians = useApi<Guardian[]>(open ? `/students/${studentId}/guardians` : null);
  const message = `Yth. Bapak/Ibu wali ${name}, kami dari ${school?.name ?? 'sekolah'}. Pada ${formatDate(date)}${subject ? ` (pelajaran ${subject})` : ''}, ananda tercatat: ${statusText[status]}.`;
  return open ? (
    <GuardianContacts guardians={guardians} message={message} />
  ) : (
    <Button type="button" variant="ghost" size="sm" className="w-fit" onClick={() => setOpen(true)}>
      Kabari wali lewat WhatsApp
    </Button>
  );
}
