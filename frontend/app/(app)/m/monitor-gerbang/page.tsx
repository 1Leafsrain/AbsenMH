'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { effectLabel, resultText } from '@/components/devices';
import { dotted, type GateLive, type GateTap, longDate, useGateLive } from '@/components/gate-live';
import { dayNames } from '@/components/school-days';
import { PageTitle, Panel, Status } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { statusText } from '@/lib/attendance';
import { cn } from '@/lib/utils';

const REFRESH_MS = 3_000;

const tiles: { key: keyof GateLive['counts']; label: string; tone?: string }[] = [
  { key: 'students', label: 'Siswa aktif' },
  { key: 'present', label: `${statusText.PRESENT} tepat waktu`, tone: 'text-emerald-700' },
  { key: 'late', label: statusText.LATE, tone: 'text-amber-700' },
  { key: 'notYet', label: 'Belum tercatat' },
  { key: 'sick', label: statusText.SICK },
  { key: 'excused', label: statusText.EXCUSED },
  { key: 'absent', label: statusText.ABSENT, tone: 'text-red-700' },
  { key: 'departed', label: 'Sudah pulang' },
  { key: 'leftEarly', label: 'Pulang lebih awal', tone: 'text-amber-700' },
];

/** Taps someone should follow up: a card the school does not know or blocked, or going home without having arrived. */
const problem = (tap: GateTap) =>
  tap.result === 'UNKNOWN_CREDENTIAL' ||
  tap.result === 'BLOCKED_CREDENTIAL' ||
  tap.result === 'NO_CONSENT' ||
  ['LEFT_NO_ARRIVAL', 'NO_CLASS', 'OUT_OF_YEAR'].includes(tap.effect ?? '');
const notable = (tap: GateTap) => ['LATE', 'STAFF_LATE', 'LEFT_EARLY', 'STAFF_CHECK_OUT_ONLY'].includes(tap.effect ?? '');

const seen = (value: string | null) =>
  value ? new Date(value).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'belum pernah';

export default function GateMonitor() {
  const admin = useSession().me.membership?.role === 'SCHOOL_ADMIN';
  const { live, error, loading } = useGateLive(admin, REFRESH_MS);
  const [onlyProblems, setOnlyProblems] = useState(false);
  if (!admin) return <Status error="Halaman ini hanya untuk admin sekolah." />;

  const taps = live?.recent.filter((tap) => !onlyProblems || problem(tap)) ?? [];
  const times = live?.settings;

  return (
    <>
      <PageTitle title="Monitor Gerbang" description="Ketukan kartu di gerbang hari ini. Halaman ini diperbarui tiap 3 detik selama terbuka." />
      <Status loading={loading} error={live ? undefined : error} />
      {live && error && <p role="alert" className="text-sm text-destructive">Gagal memperbarui: {error} Data terakhir tetap ditampilkan.</p>}

      {live && times && (
        <>
          <div className="grid gap-1 text-sm">
            <p className="font-semibold">
              {longDate(live.date)} · pukul {dotted(live.time)}
            </p>
            {/* Only when the server says so: an older server that does not know school days sends nothing. */}
            {live.schoolDay === false && (
              <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
                Hari ini bukan hari sekolah (hari sekolah: {dayNames(times.schoolDays ?? [])}), jadi ketukan siswa tidak mencatat absen masuk dan angka &quot;Belum tercatat&quot; bisa diabaikan.
              </p>
            )}
            <p className="text-muted-foreground">
              Jam masuk {times.attendanceStart ? `${dotted(times.attendanceStart)} (toleransi ${times.lateAfterMinutes} menit)` : 'belum diatur'} · absen pulang dibuka{' '}
              {times.departureStart ? dotted(times.departureStart) : 'belum diatur'} · jam pulang {times.dismissalTime ? dotted(times.dismissalTime) : 'belum diatur'} ·{' '}
              <Link href="/m/perangkat" className="font-semibold text-primary hover:underline">Ubah</Link> ·{' '}
              <a href="/gerbang" target="_blank" rel="noopener" className="font-semibold text-primary hover:underline">Buka layar gerbang</a>
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {tiles.map((tile) => (
              <div key={tile.key} className="rounded-xl border bg-card p-3 shadow-xs">
                <dt className="text-sm text-muted-foreground">{tile.label}</dt>
                <dd className={cn('text-3xl font-extrabold tabular-nums', tile.tone)}>{live.counts[tile.key]}</dd>
              </div>
            ))}
          </dl>

          <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
            <Panel title="Ketukan terbaru">
              <label className="mb-3 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={onlyProblems} onChange={(event) => setOnlyProblems(event.target.checked)} />
                Hanya yang perlu ditindaklanjuti (kartu tidak dikenal atau diblokir, pulang tanpa absen masuk)
              </label>
              <Status empty={taps.length === 0 ? (onlyProblems ? 'Tidak ada yang perlu ditindaklanjuti.' : 'Belum ada ketukan hari ini.') : undefined} />
              <ul className="grid gap-1.5">
                {taps.map((tap) => {
                  const bad = problem(tap);
                  const odd = !bad && notable(tap);
                  const accepted = tap.result === 'ACCEPTED' || tap.result === 'DUPLICATE';
                  return (
                    <li
                      key={tap.id}
                      className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3 py-2 text-sm', bad && 'border-red-300 bg-red-50', odd && 'border-amber-300 bg-amber-50')}
                    >
                      <span className="w-12 font-mono tabular-nums">{dotted(tap.time)}</span>
                      <span className="min-w-40 flex-1">
                        {tap.holder ? (
                          <>
                            <b>{tap.holder}</b>
                            <span className="text-muted-foreground"> · {tap.holderType === 'TEACHER' ? 'Guru' : (tap.className ?? 'tanpa kelas')}</span>
                          </>
                        ) : (
                          <span className="italic">
                            Kartu <span className="font-mono not-italic">{tap.identifier}</span>
                          </span>
                        )}
                      </span>
                      {accepted && <Badge variant="outline">{tap.direction === 'IN' ? 'Masuk' : 'Pulang'}</Badge>}
                      <span className={cn(bad ? 'font-semibold text-red-800' : odd ? 'font-semibold text-amber-800' : 'text-muted-foreground')}>
                        {tap.result === 'ACCEPTED' ? effectLabel(tap.effect) : resultText[tap.result]}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {tap.device.name}
                        {tap.simulated ? ' (simulasi)' : ''}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {live.recent.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Menampilkan 50 ketukan terakhir hari ini. Log lengkap ada di Kartu & Perangkat Absensi.</p>}
            </Panel>

            <Panel title="Perangkat">
              <Status empty={live.devices.length === 0 ? 'Belum ada perangkat aktif. Tambahkan di Kartu & Perangkat Absensi.' : undefined} />
              <ul className="grid gap-2 text-sm">
                {live.devices.map((device) => (
                  <li key={device.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border p-3">
                    <span className="min-w-32 flex-1">
                      <b>{device.name}</b>
                      {device.location && <span className="text-muted-foreground"> · {device.location}</span>}
                      <br />
                      <span className="text-xs text-muted-foreground">Terakhir aktif {seen(device.lastSeenAt)}</span>
                    </span>
                    {device.simulated ? (
                      <Badge variant="secondary">Simulasi</Badge>
                    ) : (
                      <Badge variant={device.online ? 'default' : 'destructive'}>{device.online ? 'Tersambung' : 'Tidak tersambung'}</Badge>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">Layar gerbang melapor tiap 30 detik. Tidak tersambung berarti tidak ada kabar lebih dari 2 menit.</p>
            </Panel>
          </div>
        </>
      )}
    </>
  );
}
