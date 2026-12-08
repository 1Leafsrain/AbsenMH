'use client';

import { CircleAlert, CircleCheck, Clock, Info, type LucideIcon, Maximize, Nfc } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react';
import { Field, Form, Panel } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** What the API lets the gate show: no student number, no phone. Times are the school's own (YYYY-MM-DD, HH:MM). */
interface Display {
  name: string;
  className: string | null;
  majorName: string | null;
  date: string;
  time: string;
  arrivedAt: string | null;
  departedAt: string | null;
}
interface Outcome {
  result: 'ACCEPTED' | 'DUPLICATE' | 'UNKNOWN_CREDENTIAL' | 'BLOCKED_CREDENTIAL' | 'NO_CONSENT';
  direction: 'IN' | 'OUT';
  effect: string | null;
  holder: { type: 'STUDENT' | 'TEACHER'; name: string } | null;
  display: Display | null;
}
interface Checkin {
  device: { name: string; location: string | null };
  school: { name: string };
  timezone: string;
  serverTime: string;
}
/** A tap waiting for the server. Only the card number and the time: no name is ever kept on this screen. */
interface Pending {
  eventKey: string;
  identifier: string;
  occurredAt: string;
}
type Tone = 'good' | 'warn' | 'bad' | 'info';
interface Shown {
  tone: Tone;
  title: string;
  detail: string;
  display: Display | null;
  teacher: boolean;
}
type Link = 'checking' | 'online' | 'offline' | 'refused';

/** Taps kept while the server is away. Past this the oldest are dropped and counted. */
const MAX_PENDING = 5_000;

interface Answer<T> {
  status: number;
  ok: boolean;
  data?: T;
  message?: string;
}

/** Calls this page's own route handlers, which add the device token on the server. Status 0 means no network. */
async function call<T>(path: string, init: RequestInit = {}): Promise<Answer<T>> {
  try {
    const response = await fetch(`/gerbang/api/${path}`, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(15_000), ...init });
    const payload = await response.json().catch(() => null);
    return { status: response.status, ok: response.ok && payload?.success === true, data: payload?.data, message: payload?.error?.message };
  } catch {
    return { status: 0, ok: false, message: 'Layar ini tidak terhubung ke jaringan.' };
  }
}
const json = (body: unknown): RequestInit => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** crypto.randomUUID needs HTTPS or localhost; a gate on a plain-HTTP school network falls back to random bytes. */
function newKey() {
  if (typeof crypto.randomUUID === 'function') return `gate-${crypto.randomUUID()}`;
  return `gate-${Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

let sound: AudioContext | undefined;
const beeps: Record<Tone, number[]> = { good: [880], info: [660], warn: [660, 660], bad: [330, 330] };

/** A short beep, so whoever tapped hears the result without reading the screen. */
function beep(tone: Tone) {
  try {
    const context = (sound ??= new AudioContext());
    if (context.state === 'suspended') void context.resume();
    beeps[tone].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.value = 0.15;
      oscillator.connect(gain).connect(context.destination);
      const start = context.currentTime + index * 0.22;
      oscillator.start(start);
      oscillator.stop(start + 0.15);
    });
  } catch {
    // A screen without sound still shows the result.
  }
}

const dotted = (clock: string) => clock.replace(':', '.');
const longDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const classLine = ({ className, majorName }: Display) =>
  className ? `${/^kelas\b/i.test(className) ? '' : 'Kelas '}${className}${majorName ? ` · ${majorName}` : ''}` : '';

const nobody = { display: null, teacher: false };
const waiting: Shown = { ...nobody, tone: 'warn', title: 'Tersimpan di layar ini', detail: 'Server belum tersambung. Ketukan dikirim otomatis begitu tersambung lagi.' };
const behind: Shown = { ...nobody, tone: 'info', title: 'Tersimpan di layar ini', detail: 'Dikirim otomatis setelah ketukan sebelumnya terkirim.' };

function shownOf(outcome: Outcome): Shown {
  const base = { display: outcome.display, teacher: outcome.holder?.type === 'TEACHER' };
  const at = (clock: string | null | undefined) => (clock ? ` pukul ${dotted(clock)}` : '');
  const arrived = at(outcome.display?.arrivedAt);
  const left = at(outcome.display?.departedAt);
  if (outcome.result === 'UNKNOWN_CREDENTIAL') return { ...nobody, tone: 'bad', title: 'Kartu tidak dikenal', detail: 'Kartu ini belum terdaftar. Lapor ke petugas piket atau tata usaha.' };
  if (outcome.result === 'BLOCKED_CREDENTIAL') return { ...nobody, tone: 'bad', title: 'Kartu diblokir', detail: 'Kartu ini tidak bisa dipakai. Lapor ke petugas piket atau tata usaha.' };
  if (outcome.result === 'NO_CONSENT') return { ...nobody, tone: 'bad', title: 'Belum bisa dipakai', detail: 'Persetujuan wali belum dicatat. Lapor ke tata usaha.' };
  if (outcome.result === 'DUPLICATE') return { ...base, tone: 'info', title: 'Sudah tercatat', detail: 'Kartu baru saja ditempelkan, tidak perlu diulang.' };
  switch (outcome.effect) {
    case 'PRESENT':
    case 'STAFF_PRESENT':
      return { ...base, tone: 'good', title: 'Selamat datang', detail: 'Tepat waktu' };
    case 'LATE':
    case 'STAFF_LATE':
      return { ...base, tone: 'warn', title: 'Selamat datang', detail: 'Terlambat' };
    case 'ALREADY_MARKED':
    case 'STAFF_KEPT':
      return { ...base, tone: 'info', title: 'Sudah absen masuk', detail: `Tercatat masuk${arrived}.` };
    case 'KEPT_MANUAL':
      return { ...base, tone: 'info', title: 'Sudah diabsen guru', detail: 'Absensi hari ini sudah diisi guru dan tidak diubah.' };
    case 'LEFT':
    case 'STAFF_CHECK_OUT':
      return { ...base, tone: 'good', title: 'Hati-hati di jalan', detail: `Tercatat pulang${left}.` };
    case 'LEFT_EARLY':
      return { ...base, tone: 'warn', title: 'Hati-hati di jalan', detail: `Pulang lebih awal${left}.` };
    case 'ALREADY_LEFT':
      return { ...base, tone: 'info', title: 'Sudah absen pulang', detail: `Tercatat pulang${left}.` };
    case 'LEFT_NO_ARRIVAL':
      return { ...base, tone: 'bad', title: 'Belum absen masuk', detail: 'Pulang tidak dicatat karena hari ini belum ada absen masuk. Lapor ke petugas piket.' };
    case 'STAFF_CHECK_OUT_ONLY':
      return { ...base, tone: 'warn', title: 'Hati-hati di jalan', detail: 'Jam pulang tercatat, tetapi hari ini belum ada absen masuk.' };
    case 'NOT_SCHOOL_DAY':
    case 'WEEKEND':
      return { ...base, tone: 'info', title: 'Bukan hari sekolah', detail: 'Absen masuk tidak dicatat hari ini.' };
    case 'NO_CLASS':
      return { ...base, tone: 'warn', title: 'Belum punya kelas', detail: 'Absensi tidak dicatat. Lapor ke tata usaha.' };
    case 'OUT_OF_YEAR':
      return { ...base, tone: 'warn', title: 'Di luar tahun ajaran', detail: 'Absensi tidak dicatat. Lapor ke tata usaha.' };
    default:
      return { ...base, tone: 'info', title: 'Tercatat', detail: '' };
  }
}

export function GateScreen({ connected }: { connected: boolean }) {
  const [ready, setReady] = useState(connected);
  return ready ? <Kiosk onDisconnect={() => setReady(false)} /> : <Setup onConnected={() => setReady(true)} />;
}

function Setup({ onConnected }: { onConnected: () => void }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 px-4 py-8">
      <Panel title="Hubungkan layar gerbang">
        <ol className="mb-4 grid list-decimal gap-1 pl-5 text-sm">
          <li>Admin membuka <b>Kartu & Perangkat Absensi</b> lalu menambah perangkat dengan mode <b>Pembaca asli atau layar gerbang</b>.</li>
          <li>Salin token yang muncul (hanya ditampilkan sekali) dan tempel di bawah.</li>
          <li>Pasang pembaca kartu USB ke komputer ini. Untuk simulasi, nomor kartu cukup diketik.</li>
        </ol>
        <Form
          submit="Hubungkan"
          onSubmit={async ({ token }) => {
            const answer = await call('device', json({ token }));
            if (!answer.ok) throw new Error(answer.message ?? 'Server absensi tidak dapat dihubungi.');
            onConnected();
          }}
        >
          <div className="grid gap-3 sm:col-span-2">
            <Field label="Token perangkat" name="token" type="password" autoComplete="off" required />
          </div>
        </Form>
        <p className="mt-3 text-xs text-muted-foreground">
          Token disimpan di browser ini sebagai cookie yang tidak bisa dibaca skrip halaman. Untuk memindah layar, admin menonaktifkan perangkat lama dan membuat token baru.
        </p>
      </Panel>
    </main>
  );
}

const linkText: Record<Link, string> = { checking: 'Menghubungkan...', online: 'Tersambung', offline: 'Server tidak tersambung', refused: 'Perangkat ditolak' };
const linkDot: Record<Link, string> = { checking: 'bg-slate-400', online: 'bg-emerald-400', offline: 'bg-amber-400', refused: 'bg-red-500' };

function Kiosk({ onDisconnect }: { onDisconnect: () => void }) {
  const [checkin, setCheckin] = useState<Checkin>();
  const [link, setLink] = useState<Link>('checking');
  const [refusal, setRefusal] = useState('');
  const [shown, setShown] = useState<Shown>();
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(0);
  const [dropped, setDropped] = useState(0);
  const [now, setNow] = useState<number>();
  /** Server clock minus this screen's clock, from the last check-in. */
  const offset = useRef(0);
  const queue = useRef<Pending[]>([]);
  const flushing = useRef(false);
  const latest = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const inputId = useId();

  const refuse = useCallback((message?: string) => {
    setLink('refused');
    setRefusal(message ?? 'Token perangkat tidak valid.');
  }, []);

  /** Sends kept taps oldest first, one at a time, so a refused tap does not hold up the others. */
  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      while (queue.current.length > 0) {
        const answer = await call<{ results: Outcome[] }>('tap', json({ events: [queue.current[0]] }));
        if (answer.status === 401) return refuse(answer.message);
        if (!answer.ok && answer.status !== 400) return setLink('offline');
        queue.current.shift();
        setPending(queue.current.length);
        if (answer.ok) setLink('online');
        else setDropped((count) => count + 1);
      }
    } finally {
      flushing.current = false;
    }
  }, [refuse]);

  const checkIn = useCallback(async () => {
    const answer = await call<Checkin>('heartbeat');
    if (answer.ok && answer.data) {
      offset.current = Date.parse(answer.data.serverTime) - Date.now();
      setCheckin(answer.data);
      setLink('online');
      void flush();
    } else if (answer.status === 401) refuse(answer.message);
    else setLink('offline');
  }, [flush, refuse]);

  // Check in now and every 30 seconds, so the live screen sees a quiet gate as online; retry kept taps meanwhile.
  useEffect(() => {
    void checkIn();
    const beat = setInterval(checkIn, 30_000);
    const retry = setInterval(() => {
      if (queue.current.length > 0) void flush();
    }, 10_000);
    window.addEventListener('online', checkIn);
    return () => {
      clearInterval(beat);
      clearInterval(retry);
      window.removeEventListener('online', checkIn);
    };
  }, [checkIn, flush]);

  useEffect(() => {
    const tick = () => setNow(Date.now() + offset.current);
    tick();
    const timer = setInterval(tick, 1_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(undefined), shown.tone === 'good' || shown.tone === 'info' ? 5_000 : 8_000);
    return () => clearTimeout(timer);
  }, [shown]);

  // A USB card reader types like a keyboard. Wherever the focus went, its first key brings it back to the card field.
  useEffect(() => {
    const refocus = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest('input, textarea, select')) return;
      if (event.key.length === 1) input.current?.focus();
    };
    document.addEventListener('keydown', refocus);
    return () => document.removeEventListener('keydown', refocus);
  }, []);

  // Kept taps live in this page only, so leaving it while some wait asks first.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (queue.current.length > 0) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  function keep(event: Pending) {
    if (queue.current.length >= MAX_PENDING) {
      queue.current.shift();
      setDropped((count) => count + 1);
    }
    queue.current.push(event);
    setPending(queue.current.length);
  }

  async function tap(raw: string) {
    const identifier = raw.trim();
    if (identifier.length < 4) return;
    const seq = (latest.current += 1);
    const event: Pending = { eventKey: newKey(), identifier, occurredAt: new Date(Date.now() + offset.current).toISOString() };
    setBusy(true);

    // Taps still waiting go first, so the server sees them in the order they happened.
    if (queue.current.length > 0) await flush();
    let next: Shown | null;
    if (queue.current.length > 0) {
      keep(event);
      // Still sending older taps (the server is there), or stopped because it is not.
      next = flushing.current ? behind : waiting;
    } else {
      // A tap sent at once takes the server's clock; the time kept above is only for a tap that has to wait.
      const answer = await call<{ results: Outcome[] }>('tap', json({ events: [{ eventKey: event.eventKey, identifier }] }));
      const outcome = answer.data?.results[0];
      if (answer.ok && outcome) {
        setLink('online');
        next = shownOf(outcome);
      } else if (answer.status === 401) {
        refuse(answer.message);
        next = null;
      } else if (answer.status === 0 || answer.status === 429 || answer.status >= 500) {
        keep(event);
        setLink('offline');
        next = waiting;
      } else {
        next = { ...nobody, tone: 'bad', title: 'Ketukan ditolak', detail: answer.message ?? 'Periksa nomor kartu.' };
      }
    }

    if (seq !== latest.current) return;
    setBusy(false);
    if (!next) return;
    setShown(next);
    beep(next.tone);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const field = input.current;
    if (!field) return;
    const value = field.value;
    field.value = '';
    void tap(value);
  }

  function fullscreen() {
    const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    change.catch(() => undefined);
    input.current?.focus();
  }

  if (link === 'refused') {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-navy px-6 text-center text-white">
        <CircleAlert aria-hidden className="size-20 text-red-300" />
        <h1 className="text-4xl font-extrabold">Perangkat tidak dikenali</h1>
        <p className="max-w-xl text-xl">
          {refusal} Perangkat ini mungkin sudah dinonaktifkan. Minta admin membuat perangkat baru di Kartu & Perangkat Absensi, lalu hubungkan ulang layar ini.
        </p>
        {pending > 0 && <p className="max-w-xl text-lg font-semibold text-gold">{pending} ketukan belum terkirim. Catat absensinya secara manual.</p>}
        <Button
          type="button"
          size="lg"
          variant="secondary"
          onClick={async () => {
            await call('device', { method: 'DELETE' });
            onDisconnect();
          }}
        >
          Hubungkan ulang
        </Button>
      </main>
    );
  }

  const zone = checkin?.timezone;
  const clockText = now === undefined ? '--.--.--' : new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: zone }).format(now);
  const dateText = now === undefined ? '' : new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: zone }).format(now);

  return (
    <main className="flex min-h-screen flex-col bg-navy text-white">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-1 px-6 py-4">
        <p className="mr-auto text-lg font-bold">
          {checkin?.school.name ?? 'Layar Gerbang'}
          {checkin && (
            <span className="font-normal text-white/80">
              {' '}· {checkin.device.name}
              {checkin.device.location ? ` (${checkin.device.location})` : ''}
            </span>
          )}
        </p>
        {pending > 0 && <p className="text-sm font-semibold text-gold">{pending} ketukan menunggu dikirim. Jangan tutup atau muat ulang halaman ini.</p>}
        {dropped > 0 && <p className="text-sm font-semibold text-red-300">{dropped} ketukan ditolak server. Catat absensinya secara manual.</p>}
        <p className="flex items-center gap-2 text-sm">
          <span aria-hidden className={cn('size-2.5 rounded-full', linkDot[link])} />
          {linkText[link]}
        </p>
      </header>

      <section className="flex flex-1 items-center justify-center px-6 py-4">
        {shown ? (
          <Result shown={shown} />
        ) : (
          <div className="grid justify-items-center gap-3 text-center">
            <p className="text-7xl font-extrabold tabular-nums sm:text-9xl">{clockText}</p>
            <p className="text-2xl text-white/90 sm:text-3xl">{dateText}</p>
            <p className="mt-10 flex items-center gap-3 text-3xl font-bold text-gold sm:text-4xl">
              <Nfc aria-hidden className="size-10" /> Tempelkan kartu Anda
            </p>
          </div>
        )}
      </section>

      <footer className="flex flex-wrap items-end gap-3 border-t border-white/15 px-6 py-4">
        <form onSubmit={submit} className="grid gap-1">
          <label htmlFor={inputId} className="text-xs text-white/70">
            Nomor kartu. Pembaca kartu mengetik di sini; untuk simulasi, ketik nomornya lalu tekan Enter.
          </label>
          <input
            id={inputId}
            ref={input}
            autoFocus
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={64}
            className="h-10 w-72 rounded-lg border border-white/30 bg-white/10 px-3 font-mono text-lg text-white focus:ring-2 focus:ring-gold focus:outline-none"
          />
        </form>
        {busy && <p className="pb-2 text-sm text-white/80">Memproses...</p>}
        <Button type="button" size="sm" variant="secondary" className="ml-auto" onClick={fullscreen}>
          <Maximize aria-hidden /> Layar penuh
        </Button>
      </footer>
    </main>
  );
}

const looks: Record<Tone, { box: string; icon: LucideIcon }> = {
  good: { box: 'bg-emerald-700', icon: CircleCheck },
  warn: { box: 'bg-amber-700', icon: Clock },
  bad: { box: 'bg-red-700', icon: CircleAlert },
  info: { box: 'bg-sky-700', icon: Info },
};

function Result({ shown }: { shown: Shown }) {
  const { box, icon: Icon } = looks[shown.tone];
  const { display } = shown;
  const group = display ? (shown.teacher ? 'Guru' : classLine(display)) : '';
  return (
    <div role="status" className={cn('grid w-full max-w-4xl justify-items-center gap-3 rounded-3xl px-8 py-10 text-center shadow-2xl', box)}>
      <Icon aria-hidden className="size-20" strokeWidth={2.2} />
      <p className="text-4xl font-extrabold sm:text-5xl">{shown.title}</p>
      {display && (
        <>
          <p className="max-w-full text-5xl font-extrabold break-words sm:text-6xl">{display.name}</p>
          {group && <p className="text-2xl font-semibold sm:text-3xl">{group}</p>}
          <p className="text-xl">
            {longDate(display.date)} · pukul {dotted(display.time)}
          </p>
        </>
      )}
      {shown.detail && <p className="text-2xl font-semibold">{shown.detail}</p>}
    </div>
  );
}
