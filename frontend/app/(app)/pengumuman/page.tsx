'use client';

import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { PostedOn } from '@/components/bulletin';
import { Attachments, FileField } from '@/components/files';
import { ConfirmButton, Field, Form, PageTitle, Panel, Select, Status, TextArea } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';
import { type Announcement, audienceLabel } from '@/lib/types';

export default function Announcements() {
  const admin = useSession().me.membership?.role === 'SCHOOL_ADMIN';
  const [cursors, setCursors] = useState<string[]>([]);
  const [editing, setEditing] = useState<Announcement>();
  const cursor = cursors.at(-1);
  const { data, nextCursor, loading, error, reload } = useApi<Announcement[]>(`/announcements${cursor ? `?cursor=${cursor}` : ''}`);

  function refresh() {
    setCursors([]);
    reload();
  }

  return (
    <>
      <PageTitle title="Pengumuman" description={admin ? 'Terbitkan informasi untuk warga sekolah.' : 'Informasi dari sekolah.'} />
      {admin && (
        <Panel title={editing ? 'Ubah pengumuman' : 'Buat pengumuman'}>
          <Form
            key={editing?.id ?? 'new'}
            submit={editing ? 'Simpan perubahan' : 'Terbitkan'}
            onSubmit={async ({ important, ...values }) => {
              await api(editing ? `/announcements/${editing.id}` : '/announcements', {
                method: editing ? 'PUT' : 'POST',
                body: { ...values, important: important === 'yes' },
              });
              setEditing(undefined);
              refresh();
            }}
          >
            <Field label="Judul" name="title" required maxLength={120} defaultValue={editing?.title} />
            <Select label="Ditujukan untuk" name="audience" defaultValue={editing?.audience ?? 'ALL'}>
              {Object.entries(audienceLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
            <TextArea label="Isi" name="body" required maxLength={2000} defaultValue={editing?.body} />
            <Select label="Tandai penting (tampil di dashboard admin)" name="important" defaultValue={editing?.important ? 'yes' : 'no'}>
              <option value="no">Tidak</option>
              <option value="yes">Ya</option>
            </Select>
            <FileField label="Gambar (opsional)" name="imageFileId" purpose="ATTACHMENT" image current={editing?.image} />
            <FileField label="Lampiran (opsional)" name="attachmentFileId" purpose="ATTACHMENT" current={editing?.attachment} />
          </Form>
          {editing && <Button type="button" variant="ghost" className="mt-2" onClick={() => setEditing(undefined)}>Batal mengubah</Button>}
        </Panel>
      )}
      <Status loading={loading} error={error} empty={data?.length === 0 ? 'Belum ada pengumuman.' : undefined} />
      <ul className="grid gap-3">
        {data?.map((item) => (
          <li key={item.id} className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-auto font-bold break-words">{item.title}</h2>
              {item.important && <Badge className="bg-gold text-navy">Penting</Badge>}
              {admin && <Badge variant="secondary">Untuk: {audienceLabel[item.audience]}</Badge>}
            </div>
            <p className="mt-2 text-sm break-words whitespace-pre-line">{item.body}</p>
            <Attachments image={item.image} attachment={item.attachment} />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <PostedOn at={item.createdAt} className="mr-auto text-xs" />
              {admin && (
                <>
                  <Button type="button" size="sm" variant="outline" onClick={() => { setEditing(item); window.scrollTo({ top: 0 }); }}>Ubah</Button>
                  <ConfirmButton
                    label="Hapus"
                    onConfirm={async () => {
                      await api(`/announcements/${item.id}`, { method: 'DELETE' });
                      if (editing?.id === item.id) setEditing(undefined);
                      refresh();
                    }}
                  />
                </>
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
