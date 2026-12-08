'use client';

import { useState } from 'react';
import { StudentPicker } from '@/components/people-picker';
import { ConfirmButton, Field, Form, Panel, Select, Status, TextArea } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';
import type { Teacher } from '@/lib/types';

export interface Device {
  id: string;
  name: string;
  kind: 'RFID_READER' | 'FACE_TERMINAL';
  location: string | null;
  simulated: boolean;
  lastSeenAt: string | null;
  revokedAt: string | null;
}
interface Credential {
  id: string;
  kind: 'RFID_CARD' | 'FACE_REF';
  identifier: string;
  status: 'ACTIVE' | 'BLOCKED';
  consentRecordedAt: string | null;
  consentNote: string | null;
  student: { id: string; fullName: string; studentNumber: string } | null;
  teacher: { id: string; fullName: string; employeeNumber: string } | null;
}
export interface TapEvent {
  id: string;
  identifier: string;
  direction: 'IN' | 'OUT';
  occurredAt: string;
  result: keyof typeof resultText;
  effect: string | null;
  simulated: boolean;
  device: { name: string };
  holder: string | null;
}
interface Outcome {
  result: keyof typeof resultText;
  direction: 'IN' | 'OUT';
  effect: string | null;
  holder: { type: 'STUDENT' | 'TEACHER'; name: string } | null;
}

const kindText = { RFID_READER: 'Pembaca kartu RFID', FACE_TERMINAL: 'Terminal Face ID' };
export const resultText = {
  ACCEPTED: 'Diterima',
  DUPLICATE: 'Ketukan ganda (diabaikan)',
  UNKNOWN_CREDENTIAL: 'Kartu tidak dikenal',
  BLOCKED_CREDENTIAL: 'Kartu diblokir',
  NO_CONSENT: 'Persetujuan belum dicatat',
};
const effectText: Record<string, string> = {
  PRESENT: 'Tercatat hadir',
  LATE: 'Tercatat terlambat',
  KEPT_MANUAL: 'Tidak diubah: sudah diisi guru',
  ALREADY_MARKED: 'Sudah tercatat sebelumnya',
  WEEKEND: 'Akhir pekan: absensi tidak dicatat',
  NO_CLASS: 'Siswa belum punya kelas aktif',
  OUT_OF_YEAR: 'Di luar tahun ajaran',
  LEFT: 'Tercatat pulang',
  LEFT_EARLY: 'Pulang lebih awal',
  ALREADY_LEFT: 'Sudah tercatat pulang sebelumnya',
  LEFT_NO_ARRIVAL: 'Pulang tanpa absen masuk: tidak dicatat',
  STAFF_PRESENT: 'Absen guru: hadir',
  STAFF_LATE: 'Absen guru: terlambat',
  STAFF_KEPT: 'Absen guru sudah ada',
  STAFF_CHECK_OUT: 'Absen guru: jam pulang tercatat',
  STAFF_CHECK_OUT_ONLY: 'Absen guru: hanya jam pulang',
};
export const effectLabel = (effect: string | null) => (effect ? (effectText[effect] ?? effect) : 'Tidak ada perubahan');
const when = (value: string | null) => (value ? new Date(value).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'belum pernah');

/** A secret shown once, with a copy button. */
function Once({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div role="status" className="grid gap-2 rounded-xl border border-primary/40 bg-card p-4 text-sm">
      <p className="font-semibold">{title}</p>
      <p className="rounded-lg bg-muted p-2 font-mono text-xs break-all select-all">{text}</p>
      <p className="text-muted-foreground">Hanya ditampilkan sekali. Hanya hash-nya yang disimpan, jadi token yang hilang berarti membuat perangkat baru.</p>
      <div className="flex gap-2">
        <Button type="button" size="sm" onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); }}>{copied ? 'Tersalin' : 'Salin'}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>Tutup</Button>
      </div>
    </div>
  );
}

export interface AttendanceTimes {
  attendanceStart: string | null;
  lateAfterMinutes: number;
  departureStart: string | null;
  dismissalTime: string | null;
}

export function StartTimePanel() {
  const settings = useApi<AttendanceTimes>('/settings/attendance');
  const [saved, setSaved] = useState(false);
  const times = settings.data;
  return (
    <Panel title="Jam masuk dan pulang">
      <div className="mb-3 grid gap-1 text-sm text-muted-foreground">
        <p>Ketukan setelah jam masuk ditambah toleransi tercatat terlambat. Kosongkan jam masuk bila tidak ingin ketukan menandai terlambat.</p>
        <p>
          Mulai jam absen pulang dibuka, ketukan dihitung pulang; ketukan sebelum jam pulang tercatat pulang lebih awal. Tanpa jam absen pulang, ketukan pertama
          hari itu dihitung masuk dan berikutnya pulang, jadi siswa yang menempel kartu dua kali di pagi hari tercatat pulang.
        </p>
      </div>
      <Status loading={settings.loading} error={settings.error} />
      {times && (
        <Form
          key={JSON.stringify(times)}
          submit="Simpan"
          onSubmit={async ({ attendanceStart, lateAfterMinutes, departureStart, dismissalTime }) => {
            setSaved(false);
            await api('/settings/attendance', {
              method: 'PUT',
              body: {
                ...(attendanceStart ? { attendanceStart } : {}),
                lateAfterMinutes: Number(lateAfterMinutes ?? 0),
                ...(departureStart ? { departureStart } : {}),
                ...(dismissalTime ? { dismissalTime } : {}),
              },
            });
            settings.reload();
            setSaved(true);
          }}
        >
          <Field label="Jam masuk (JJ:MM)" name="attendanceStart" type="time" defaultValue={times.attendanceStart ?? ''} />
          <Field label="Toleransi terlambat (menit)" name="lateAfterMinutes" type="number" min={0} max={240} defaultValue={times.lateAfterMinutes} required />
          <Field label="Absen pulang dibuka mulai (JJ:MM)" name="departureStart" type="time" defaultValue={times.departureStart ?? ''} />
          <Field label="Jam pulang (JJ:MM)" name="dismissalTime" type="time" defaultValue={times.dismissalTime ?? ''} />
        </Form>
      )}
      {saved && <p role="status" className="mt-3 text-sm font-semibold text-green-700">Tersimpan.</p>}
    </Panel>
  );
}

export function DevicesPanel({ devices }: { devices: ReturnType<typeof useApi<Device[]>> }) {
  const [token, setToken] = useState<{ name: string; token: string; real: boolean }>();
  const [kind, setKind] = useState('RFID_READER');
  return (
    <Panel title="Perangkat">
      {token && <Once title={`Token untuk ${token.name}`} text={token.token} onClose={() => setToken(undefined)} />}
      {token?.real && (
        <p className="mt-2 text-sm">
          Untuk layar gerbang: buka{' '}
          <a href="/gerbang" target="_blank" rel="noopener" className="font-semibold text-primary underline underline-offset-2">/gerbang</a>{' '}
          di komputer gerbang, lalu tempel token ini. Pantau ketukannya di{' '}
          <a href="/m/monitor-gerbang" className="font-semibold text-primary underline underline-offset-2">Monitor Gerbang</a>.
        </p>
      )}
      <Status loading={devices.loading} error={devices.error} empty={devices.data?.length === 0 ? 'Belum ada perangkat.' : undefined} />
      <ul className="my-3 grid gap-2 text-sm">
        {devices.data?.map((device) => (
          <li key={device.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border p-3">
            <span className="min-w-40 flex-1">
              <b>{device.name}</b>
              <br />
              <span className="text-muted-foreground">{kindText[device.kind]}{device.location ? ` · ${device.location}` : ''} · terakhir aktif {when(device.lastSeenAt)}</span>
            </span>
            <Badge variant={device.simulated ? 'secondary' : 'default'}>{device.simulated ? 'Simulasi' : 'Perangkat asli'}</Badge>
            {device.revokedAt ? (
              <Badge variant="destructive">Dinonaktifkan</Badge>
            ) : (
              <ConfirmButton
                label="Nonaktifkan"
                yes="Ya, nonaktifkan"
                onConfirm={async () => {
                  await api(`/devices/${device.id}/revoke`, { method: 'POST', body: {} });
                  devices.reload();
                }}
              />
            )}
          </li>
        ))}
      </ul>
      <Form
        submit="Tambah perangkat"
        onSubmit={async ({ name, kind: chosen, location, mode }) => {
          const simulated = chosen === 'FACE_TERMINAL' || mode !== 'real';
          const { data } = await api<{ token: string }>('/devices', { method: 'POST', body: { name, kind: chosen, simulated, ...(location ? { location } : {}) } });
          setToken({ name, token: data.token, real: !simulated });
          devices.reload();
        }}
      >
        <Field label="Nama perangkat" name="name" required maxLength={80} />
        <Field label="Lokasi (opsional)" name="location" maxLength={100} />
        <Select label="Jenis" name="kind" value={kind} onChange={(event) => setKind(event.target.value)}>
          <option value="RFID_READER">Pembaca kartu RFID</option>
          <option value="FACE_TERMINAL">Terminal Face ID (hanya simulasi)</option>
        </Select>
        <Select label="Mode" name="mode" defaultValue="simulated" disabled={kind === 'FACE_TERMINAL'}>
          <option value="simulated">Simulasi: ketukan diketik admin di bawah</option>
          <option value="real">Pembaca asli atau layar gerbang: mengirim sendiri dengan token</option>
        </Select>
      </Form>
    </Panel>
  );
}

export function Simulator({ devices, onTap }: { devices: Device[]; onTap: () => void }) {
  const usable = devices.filter((device) => device.simulated && !device.revokedAt);
  const [outcome, setOutcome] = useState<Outcome>();
  return (
    <Panel title="Simulator ketukan">
      <p className="mb-3 text-sm text-muted-foreground">
        Mengetik nomor kartu sama dengan menempelkan kartu ke perangkat simulasi. Hasilnya memakai kode yang sama dengan pembaca asli, jadi absensi sungguhan ikut tercatat.
      </p>
      {usable.length === 0 ? (
        <Status empty="Tambahkan perangkat berstatus Simulasi terlebih dahulu." />
      ) : (
        <Form
          submit="Ketuk"
          onSubmit={async ({ deviceId, identifier, direction }) => {
            const { data } = await api<Outcome>(`/devices/${deviceId}/simulate-tap`, { method: 'POST', body: { identifier, ...(direction ? { direction } : {}) } });
            setOutcome(data);
            onTap();
          }}
        >
          <Select label="Perangkat" name="deviceId" defaultValue={usable[0].id}>
            {usable.map((device) => <option key={device.id} value={device.id}>{device.name} ({kindText[device.kind]})</option>)}
          </Select>
          <Field label="Nomor kartu (heksadesimal) atau referensi wajah" name="identifier" required maxLength={64} autoComplete="off" />
          <Select label="Arah" name="direction" defaultValue="">
            <option value="">Otomatis (menurut jam absen pulang)</option>
            <option value="IN">Masuk</option>
            <option value="OUT">Pulang</option>
          </Select>
        </Form>
      )}
      {outcome && (
        <p role="status" className="mt-3 rounded-lg bg-muted p-3 text-sm">
          <b>{resultText[outcome.result]}</b>
          {outcome.holder && <> · {outcome.holder.name} ({outcome.holder.type === 'STUDENT' ? 'siswa' : 'guru'}, {outcome.direction === 'IN' ? 'masuk' : 'pulang'})</>}
          {outcome.result === 'ACCEPTED' && <> · {effectLabel(outcome.effect)}</>}
        </p>
      )}
    </Panel>
  );
}

export function CredentialsPanel({ onChange }: { onChange: () => void }) {
  const credentials = useApi<Credential[]>('/credentials?limit=100');
  const teachers = useApi<Teacher[]>('/teachers');
  const [holder, setHolder] = useState<'STUDENT' | 'TEACHER'>('STUDENT');
  const [student, setStudent] = useState<{ id: string; fullName: string; studentNumber: string } | null>(null);
  const [kind, setKind] = useState<'RFID_CARD' | 'FACE_REF'>('RFID_CARD');
  const [consenting, setConsenting] = useState<string>();

  const refresh = () => {
    credentials.reload();
    onChange();
  };

  return (
    <Panel title="Kartu dan referensi wajah">
      <Status loading={credentials.loading} error={credentials.error} empty={credentials.data?.length === 0 ? 'Belum ada kartu terdaftar.' : undefined} />
      <ul className="my-3 grid gap-2 text-sm">
        {credentials.data?.map((credential) => (
          <li key={credential.id} className="grid gap-2 rounded-lg border p-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="min-w-40 flex-1">
                <b>{credential.student?.fullName ?? credential.teacher?.fullName}</b>{' '}
                <span className="text-muted-foreground">{credential.student ? `siswa ${credential.student.studentNumber}` : `guru ${credential.teacher?.employeeNumber}`}</span>
                <br />
                <span className="font-mono text-xs">{credential.kind === 'RFID_CARD' ? 'Kartu' : 'Wajah'} {credential.identifier}</span>
              </span>
              {credential.kind === 'FACE_REF' && (
                <Badge variant={credential.consentRecordedAt ? 'default' : 'destructive'}>{credential.consentRecordedAt ? 'Persetujuan tercatat' : 'Belum ada persetujuan'}</Badge>
              )}
              <Badge variant={credential.status === 'ACTIVE' ? 'default' : 'destructive'}>{credential.status === 'ACTIVE' ? 'Aktif' : 'Diblokir'}</Badge>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  await api(`/credentials/${credential.id}/${credential.status === 'ACTIVE' ? 'block' : 'unblock'}`, { method: 'POST', body: {} });
                  refresh();
                }}
              >
                {credential.status === 'ACTIVE' ? 'Blokir' : 'Buka blokir'}
              </Button>
              {credential.kind === 'FACE_REF' &&
                (credential.consentRecordedAt ? (
                  <ConfirmButton
                    label="Cabut persetujuan"
                    yes="Ya, cabut"
                    onConfirm={async () => {
                      await api(`/credentials/${credential.id}/withdraw-consent`, { method: 'POST', body: {} });
                      refresh();
                    }}
                  />
                ) : (
                  <Button type="button" size="sm" variant="outline" onClick={() => setConsenting(consenting === credential.id ? undefined : credential.id)}>Catat persetujuan</Button>
                ))}
            </div>
            {credential.consentNote && <p className="text-xs text-muted-foreground">Catatan persetujuan: {credential.consentNote}</p>}
            {consenting === credential.id && (
              <Form
                submit="Simpan persetujuan"
                onSubmit={async ({ note }) => {
                  await api(`/credentials/${credential.id}/consent`, { method: 'POST', body: { note } });
                  setConsenting(undefined);
                  refresh();
                }}
              >
                <TextArea label="Siapa yang menyetujui, kapan, dan lewat apa (surat atau formulir). Jangan menempel berkas atau foto di sini." name="note" required maxLength={300} rows={2} />
              </Form>
            )}
          </li>
        ))}
      </ul>

      <h3 className="mb-2 font-semibold">Daftarkan kartu atau referensi</h3>
      <Form
        submit="Daftarkan"
        onSubmit={async ({ identifier, teacherId }) => {
          if (holder === 'STUDENT' && !student) throw new Error('Pilih siswa terlebih dahulu.');
          if (holder === 'TEACHER' && !teacherId) throw new Error('Pilih guru terlebih dahulu.');
          await api('/credentials', { method: 'POST', body: { kind, identifier, ...(holder === 'STUDENT' ? { studentId: student!.id } : { teacherId }) } });
          setStudent(null);
          refresh();
        }}
      >
        <Select label="Jenis" value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
          <option value="RFID_CARD">Kartu RFID</option>
          <option value="FACE_REF">Referensi wajah (simulasi)</option>
        </Select>
        <Field
          label={kind === 'RFID_CARD' ? 'Nomor kartu (A-F, 0-9; 4-20 karakter)' : 'Referensi (huruf, angka, - dan _)'}
          name="identifier"
          required
          maxLength={64}
          autoComplete="off"
        />
        <Select label="Pemilik" value={holder} onChange={(event) => setHolder(event.target.value as typeof holder)}>
          <option value="STUDENT">Siswa</option>
          <option value="TEACHER">Guru</option>
        </Select>
        {holder === 'TEACHER' ? (
          <Select label="Guru" name="teacherId" defaultValue="">
            <option value="" disabled>Pilih guru</option>
            {teachers.data?.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.fullName} ({teacher.employeeNumber})</option>)}
          </Select>
        ) : (
          <StudentPicker picked={student} onPick={setStudent} />
        )}
      </Form>
      {kind === 'FACE_REF' && (
        <p className="mt-3 text-xs text-muted-foreground">
          Yang disimpan hanya kode referensi dari terminal. Foto dan data wajah tidak pernah disimpan di sini. Referensi baru bekerja setelah persetujuan wali tercatat.
        </p>
      )}
    </Panel>
  );
}

export type TapEvents = ReturnType<typeof useApi<TapEvent[]>>;

export function EventsPanel({ events }: { events: TapEvents }) {
  return (
    <Panel title="Log ketukan terakhir">
      <Button type="button" size="sm" variant="outline" className="mb-3" onClick={events.reload}>Segarkan</Button>
      <Status loading={events.loading} error={events.error} empty={events.data?.length === 0 ? 'Belum ada ketukan.' : undefined} />
      <ul className="grid gap-1 text-sm">
        {events.data?.map((event) => (
          <li key={event.id} className="flex flex-wrap items-center gap-x-3 rounded-md border px-3 py-1.5">
            <span className="text-muted-foreground">{when(event.occurredAt)}</span>
            <span className="min-w-32">{event.holder ?? <i>tidak dikenal</i>}</span>
            <span className="font-mono text-xs">{event.identifier}</span>
            <Badge variant={event.result === 'ACCEPTED' ? 'default' : 'secondary'}>{resultText[event.result]}</Badge>
            <span className="text-muted-foreground">{event.direction === 'IN' ? 'masuk' : 'pulang'} · {event.device.name}{event.simulated ? ' (simulasi)' : ''}</span>
            {event.result === 'ACCEPTED' && <span className="text-xs text-muted-foreground">{effectLabel(event.effect)}</span>}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
