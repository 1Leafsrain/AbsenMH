'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useSession } from '@/components/app-shell';
import { dateRange, formatDate, timeRange } from '@/components/bulletin';
import { Attachments, FileField } from '@/components/files';
import { ConfirmButton, Field, Form, PageTitle, Panel, Select, Status, TextArea } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';
import { type AgendaEvent, audienceLabel, categoryLabel, type EventCategory } from '@/lib/types';

export default function AgendaPage() {
  return (
    <Suspense fallback={<Status loading />}>
      <FilteredAgenda />
    </Suspense>
  );
}

/** `?kategori=libur` opens the list already filtered. */
function FilteredAgenda() {
  const wanted = useSearchParams().get('kategori')?.toLowerCase();
  const initial = Object.entries(categoryLabel).find(([, label]) => label.toLowerCase() === wanted)?.[0] ?? '';
  return <Agenda key={initial} initialCategory={initial as EventCategory | ''} />;
}

function Agenda({ initialCategory }: { initialCategory: EventCategory | '' }) {
  const admin = useSession().me.membership?.role === 'SCHOOL_ADMIN';
  const [category, setCategory] = useState(initialCategory);
  const [period, setPeriod] = useState('upcoming');
  const [cursors, setCursors] = useState<string[]>([]);
  const [editing, setEditing] = useState<AgendaEvent>();
  const params = new URLSearchParams({ period });
  if (category) params.set('category', category);
  const cursor = cursors.at(-1);
  if (cursor) params.set('cursor', cursor);
  const { data, nextCursor, loading, error, reload } = useApi<AgendaEvent[]>(`/agenda-events?${params}`);

  function refresh() {
    setCursors([]);
    reload();
  }

  return (
    <>
      <PageTitle title="Agenda Sekolah" description="Kegiatan, rapat, ujian, dan hari libur. Pengingat muncul di halaman Notifikasi." />
      {admin && (
        <Panel title={editing ? 'Ubah agenda' : 'Tambah agenda'}>
          <Form
            key={editing?.id ?? 'new'}
            submit={editing ? 'Simpan perubahan' : 'Simpan agenda'}
            onSubmit={async ({ remindDays, repeat, repeatCount, ...values }) => {
              if (repeat && !repeatCount) throw new Error('Isi berapa kali agenda ini terjadi.');
              await api(editing ? `/agenda-events/${editing.id}` : '/agenda-events', {
                method: editing ? 'PUT' : 'POST',
                body: {
                  ...values,
                  ...(remindDays ? { remindDays: Number(remindDays) } : {}),
                  ...(repeat ? { repeat, repeatCount: Number(repeatCount) } : {}),
                },
              });
              setEditing(undefined);
              refresh();
            }}
          >
            <Field label="Judul" name="title" required maxLength={120} defaultValue={editing?.title} />
            <Select label="Jenis" name="category" defaultValue={editing?.category ?? (category || 'ACTIVITY')}>
              {Object.entries(categoryLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
            <Field label="Tanggal mulai" name="startDate" type="date" required defaultValue={editing?.startDate} />
            <Field label="Tanggal selesai (opsional)" name="endDate" type="date" defaultValue={editing?.endDate} />
            <Field label="Jam mulai (opsional)" name="startTime" type="time" defaultValue={editing?.startTime ?? ''} />
            <Field label="Jam selesai (opsional)" name="endTime" type="time" defaultValue={editing?.endTime ?? ''} />
            <Field label="Tempat (opsional)" name="location" maxLength={120} defaultValue={editing?.location ?? ''} />
            <Select label="Ditujukan untuk" name="audience" defaultValue={editing?.audience ?? 'ALL'}>
              {Object.entries(audienceLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
            <Field label="Ingatkan berapa hari sebelumnya (0-30, bawaan 7)" name="remindDays" type="number" min={0} max={30} defaultValue={editing?.remindDays ?? ''} />
            {!editing && (
              <>
                <Select label="Pengulangan" name="repeat">
                  <option value="">Tidak diulang</option>
                  <option value="WEEKLY">Tiap minggu</option>
                  <option value="MONTHLY">Tiap bulan</option>
                </Select>
                <Field label="Jumlah kejadian bila diulang (2-52)" name="repeatCount" type="number" min={2} max={52} />
              </>
            )}
            <TextArea label="Keterangan (opsional)" name="description" maxLength={1000} rows={3} defaultValue={editing?.description ?? ''} />
            <FileField label="Gambar (opsional)" name="imageFileId" purpose="ATTACHMENT" image current={editing?.image} />
            <FileField label="Lampiran (opsional)" name="attachmentFileId" purpose="ATTACHMENT" current={editing?.attachment} />
          </Form>
          {editing && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button type="button" variant="ghost" onClick={() => setEditing(undefined)}>Batal mengubah</Button>
              {editing.seriesId && <p className="text-xs text-muted-foreground">Perubahan hanya berlaku untuk tanggal ini, bukan seluruh rangkaian.</p>}
            </div>
          )}
        </Panel>
      )}
      <div className="grid gap-3 sm:max-w-md sm:grid-cols-2">
        <Select label="Tampilkan jenis" value={category} onChange={(event) => { setCategory(event.target.value as EventCategory | ''); setCursors([]); }}>
          <option value="">Semua jenis</option>
          {Object.entries(categoryLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <Select label="Waktu" value={period} onChange={(event) => { setPeriod(event.target.value); setCursors([]); }}>
          <option value="upcoming">Mendatang</option>
          <option value="past">Sudah lewat</option>
        </Select>
      </div>
      <Status loading={loading} error={error} empty={data?.length === 0 ? 'Tidak ada agenda.' : undefined} />
      <ul className="grid gap-3">
        {data?.map((item) => (
          <li key={item.id} className="flex gap-4 rounded-xl border bg-card p-4 shadow-sm">
            <p aria-hidden className="grid w-14 shrink-0 justify-items-center self-start rounded-lg bg-[#e6eefd] py-1 leading-tight text-[#1257d6]">
              <span className="text-lg font-extrabold">{item.startDate.slice(8)}</span>
              <span className="text-xs font-bold">{formatDate(item.startDate, { month: 'short' })}</span>
            </p>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="mr-auto font-bold break-words">{item.title}</h2>
                <Badge variant="secondary">{categoryLabel[item.category]}</Badge>
                {item.seriesId && <Badge variant="secondary">Berulang</Badge>}
                {admin && <Badge variant="secondary">Untuk: {audienceLabel[item.audience]}</Badge>}
              </div>
              <p className="text-sm text-muted-foreground">{[dateRange(item), timeRange(item), item.location].filter(Boolean).join(' | ')}</p>
              {item.description && <p className="mt-1 text-sm break-words whitespace-pre-line">{item.description}</p>}
              <Attachments image={item.image} attachment={item.attachment} />
              {admin && (
                <div className="mt-2 flex flex-wrap justify-end gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => { setEditing(item); window.scrollTo({ top: 0 }); }}>Ubah</Button>
                  <ConfirmButton
                    label="Hapus"
                    onConfirm={async () => {
                      await api(`/agenda-events/${item.id}`, { method: 'DELETE' });
                      if (editing?.id === item.id) setEditing(undefined);
                      refresh();
                    }}
                  />
                  {item.seriesId && (
                    <ConfirmButton
                      label="Hapus seluruh rangkaian"
                      yes="Ya, hapus semua tanggal"
                      onConfirm={async () => {
                        await api(`/agenda-events/${item.id}?series=true`, { method: 'DELETE' });
                        if (editing?.seriesId === item.seriesId) setEditing(undefined);
                        refresh();
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
      {(cursors.length > 0 || nextCursor) && (
        <div className="flex gap-2">
          <Button variant="outline" disabled={!cursors.length} onClick={() => setCursors(cursors.slice(0, -1))}>Sebelumnya</Button>
          <Button variant="outline" disabled={!nextCursor} onClick={() => nextCursor && setCursors([...cursors, nextCursor])}>Berikutnya</Button>
        </div>
      )}
    </>
  );
}
