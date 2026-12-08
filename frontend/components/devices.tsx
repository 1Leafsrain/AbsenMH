'use client';

import { useEffect, useRef, useState } from 'react';
import { ConfirmButton, Field, Form, Panel, Select, Status } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';
import { FACE_ID } from '@/lib/features';

export interface Device {
  id: string;
  name: string;
  kind: 'RFID_READER' | 'FACE_TERMINAL';
  location: string | null;
  simulated: boolean;
  lastSeenAt: string | null;
  revokedAt: string | null;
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
  NOT_SCHOOL_DAY: 'Bukan hari sekolah: absensi tidak dicatat',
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
  const box = useRef<HTMLDivElement>(null);
  // A token made from the list below appears above it, so it is brought into view.
  useEffect(() => {
    setCopied(false);
    box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [text]);
  return (
    <div ref={box} role="status" className="grid gap-2 rounded-xl border border-primary/40 bg-card p-4 text-sm">
      <p className="font-semibold">{title}</p>
      <p className="rounded-lg bg-muted p-2 font-mono text-xs break-all select-all">{text}</p>
      <p className="text-muted-foreground">
        Hanya ditampilkan sekali: yang disimpan hanya hash-nya, jadi token ini tidak bisa dilihat lagi setelah ditutup. Bila hilang, pakai Ganti token di daftar
        perangkat.
      </p>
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
              <>
                <NewToken device={device} onToken={(fresh) => setToken({ name: device.name, token: fresh, real: !device.simulated })} />
                <ConfirmButton
                  label="Nonaktifkan"
                  yes="Ya, nonaktifkan"
                  onConfirm={async () => {
                    await api(`/devices/${device.id}/revoke`, { method: 'POST', body: {} });
                    devices.reload();
                  }}
                />
              </>
            )}
          </li>
        ))}
      </ul>
      {!!devices.data?.some((device) => !device.revokedAt) && (
        <p className="mb-3 text-sm text-muted-foreground">
          Token perangkat tidak bisa dilihat ulang, karena yang disimpan hanya hash-nya (seperti kata sandi). Bila token hilang atau mungkin bocor, pilih Ganti
          token: token lama langsung berhenti berlaku, lalu tempel token baru di layar gerbang atau pembaca kartu.
        </p>
      )}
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
          {FACE_ID && <option value="FACE_TERMINAL">Terminal Face ID (hanya simulasi)</option>}
        </Select>
        <Select label="Mode" name="mode" defaultValue="simulated" disabled={kind === 'FACE_TERMINAL'}>
          <option value="simulated">Simulasi: ketukan diketik admin di bawah</option>
          <option value="real">Pembaca asli atau layar gerbang: mengirim sendiri dengan token</option>
        </Select>
      </Form>
    </Panel>
  );
}

/** Replaces a device's token after a confirmation, since the gate using the old one stops at once. */
function NewToken({ device, onToken }: { device: Device; onToken: (token: string) => void }) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function rotate() {
    setBusy(true);
    setError('');
    try {
      const { data } = await api<{ token: string }>(`/devices/${device.id}/token`, { method: 'POST', body: {} });
      onToken(data.token);
      setArmed(false);
    } catch (failure) {
      setError((failure as Error).message);
    }
    setBusy(false);
  }

  if (!armed) {
    return (
      <Button type="button" size="sm" variant="outline" onClick={() => setArmed(true)}>
        Ganti token
      </Button>
    );
  }
  return (
    <span className="flex w-full flex-wrap items-center gap-2 rounded-lg bg-muted/60 p-2">
      <span className="flex-1 text-xs">
        Token lama {device.name} langsung berhenti berlaku{device.simulated ? '' : '; layar gerbang atau pembacanya harus diisi token baru'}.
      </span>
      <Button type="button" size="sm" disabled={busy} onClick={rotate}>{busy ? 'Membuat...' : 'Ya, buat token baru'}</Button>
      <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setArmed(false)}>Batal</Button>
      {error && <span role="alert" className="w-full text-xs text-destructive">{error}</span>}
    </span>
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
          <Field label={FACE_ID ? 'Nomor kartu (heksadesimal) atau referensi wajah' : 'Nomor kartu (heksadesimal)'} name="identifier" required maxLength={64} autoComplete="off" />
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
