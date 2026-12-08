'use client';

import { MessageCircle, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { longDate } from '@/components/gate-live';
import { Field, Select, Status } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';

interface QueuedMessage {
  id: string;
  kind: 'ARRIVAL' | 'LATE' | 'DEPARTURE';
  status: 'PENDING' | 'SENT' | 'FAILED' | 'SKIPPED';
  /** Digits only, starting with 62. */
  phone: string | null;
  body: string;
  simulated: boolean;
  attempts: number;
  lastError: string | null;
  createdAt: string;
  sentAt: string | null;
  student: { fullName: string };
  guardian: { fullName: string };
}
interface QueueSummary {
  date: string;
  pending: number;
  sent: number;
  failed: number;
  skipped: number;
}

const kindText = { ARRIVAL: 'Tiba', LATE: 'Terlambat', DEPARTURE: 'Pulang' };
const stateText = { PENDING: 'Menunggu', SENT: 'Terkirim', FAILED: 'Gagal', SKIPPED: 'Dilewati' };
const stateVariant = { PENDING: 'secondary', SENT: 'default', FAILED: 'destructive', SKIPPED: 'outline' } as const;
const clockOf = (value: string) => new Date(value).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

/**
 * The messages that taps at the gate wrote for guardians, and what happened to each. Sending by hand opens WhatsApp
 * with the number only and copies the text, so the message never travels in a web address.
 */
export function GuardianQueue() {
  const [date, setDate] = useState('');
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState<string>();
  const [more, setMore] = useState<{ query: string; items: QueuedMessage[]; cursor: string | null }>();
  const [moreError, setMoreError] = useState('');
  const query = new URLSearchParams({ limit: '50', ...(date ? { date } : {}), ...(status ? { status } : {}) }).toString();
  const summary = useApi<QueueSummary>(`/guardian-messages/summary${date ? `?date=${date}` : ''}`);
  const first = useApi<QueuedMessage[]>(`/guardian-messages?${query}`);
  const extra = more?.query === query ? more : undefined;
  const items = [...(first.data ?? []), ...(extra?.items ?? [])];
  const cursor = extra ? extra.cursor : first.nextCursor;

  function refresh() {
    setMore(undefined);
    setMoreError('');
    summary.reload();
    first.reload();
  }

  async function loadMore() {
    if (!cursor) return;
    setMoreError('');
    try {
      const result = await api<QueuedMessage[]>(`/guardian-messages?${query}&cursor=${cursor}`);
      setMore({ query, items: [...(extra?.items ?? []), ...result.data], cursor: result.meta?.nextCursor ?? null });
    } catch (failure) {
      setMoreError((failure as Error).message);
    }
  }

  function copy(message: QueuedMessage) {
    setCopied(undefined);
    navigator.clipboard?.writeText(message.body).then(
      () => setCopied(message.id),
      () => undefined,
    );
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Tiap ketukan masuk dan pulang di gerbang menulis pesan untuk wali siswa. Pengiriman ke WhatsApp masih simulasi: pesan ditandai terkirim tanpa benar-benar
        dikirim. Bila status tetap Menunggu, worker pengirim di server belum berjalan.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-48">
          <Field label="Tanggal (kosong: hari ini)" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </div>
        <div className="w-44">
          <Select label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Semua</option>
            {Object.entries(stateText).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={refresh}>
          <RefreshCw aria-hidden /> Segarkan
        </Button>
      </div>
      {summary.data && (
        <div className="grid gap-2 text-sm">
          <p className="font-semibold">{longDate(summary.data.date)}</p>
          <p className="flex flex-wrap gap-2">
            <Badge variant="secondary">Menunggu {summary.data.pending}</Badge>
            <Badge>Terkirim {summary.data.sent}</Badge>
            <Badge variant="destructive">Gagal {summary.data.failed}</Badge>
            <Badge variant="outline">Dilewati, tanpa nomor {summary.data.skipped}</Badge>
          </p>
        </div>
      )}
      <Status loading={first.loading} error={first.error ?? summary.error} empty={first.data?.length === 0 ? 'Belum ada pesan pada tanggal ini.' : undefined} />
      <ul className="grid gap-2">
        {items.map((message) => (
          <li key={message.id} className="grid gap-1.5 rounded-lg border p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <b className="mr-auto">{message.student.fullName}</b>
              <Badge variant="outline">{kindText[message.kind]}</Badge>
              <Badge variant={stateVariant[message.status]}>
                {stateText[message.status]}
                {message.status === 'SENT' && message.simulated ? ' (simulasi)' : ''}
                {message.status === 'SKIPPED' ? ': tanpa nomor' : ''}
              </Badge>
            </div>
            <p className="text-muted-foreground">
              Untuk {message.guardian.fullName}
              {message.phone ? ` · +${message.phone}` : ''} · dibuat {clockOf(message.createdAt)}
              {message.sentAt ? ` · terkirim ${clockOf(message.sentAt)}` : ''}
            </p>
            <p className="rounded-md bg-muted px-3 py-2">{message.body}</p>
            {message.status === 'FAILED' && (
              <p className="text-xs text-destructive">
                Gagal setelah {message.attempts} percobaan{message.lastError ? `: ${message.lastError}` : ''}.
              </p>
            )}
            {message.phone && (
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`https://wa.me/${message.phone}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => copy(message)}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 font-semibold text-green-800 hover:bg-accent"
                >
                  <MessageCircle aria-hidden className="size-4" /> Kirim manual lewat WhatsApp
                </a>
                {copied === message.id && <span role="status" className="text-xs text-muted-foreground">Teks pesan disalin. Tempel di WhatsApp.</span>}
              </div>
            )}
          </li>
        ))}
      </ul>
      {moreError && <p role="alert" className="text-sm text-destructive">{moreError}</p>}
      {cursor && (
        <Button type="button" variant="outline" className="w-fit" onClick={loadMore}>
          Muat lagi
        </Button>
      )}
    </div>
  );
}
