'use client';

import { useSession } from '@/components/app-shell';
import { PostedOn } from '@/components/bulletin';
import { Field, Form, PageTitle, Panel, Status, TextArea } from '@/components/ui-kit';
import { api, useApi } from '@/lib/api';

interface Ticket {
  id: string;
  topic: string;
  message: string;
  reply: string | null;
  createdAt: string;
  student: { fullName: string; studentNumber: string };
}

export default function Counseling() {
  const role = useSession().me.membership?.role;
  const admin = role === 'SCHOOL_ADMIN';
  const allowed = admin || role === 'STUDENT';
  const tickets = useApi<Ticket[]>(allowed ? '/counseling-tickets' : null);
  if (!allowed) return <Status error="Anda tidak memiliki akses ke halaman ini." />;

  return (
    <>
      <PageTitle title="Konseling & Pengaduan" description="Hanya dapat dibaca oleh penulisnya dan Admin Sekolah. Dalam keadaan darurat, segera hubungi guru atau orang tua secara langsung." />
      {!admin && (
        <Panel title="Tulis pesan">
          <Form submit="Kirim" onSubmit={async (values) => { await api('/counseling-tickets', { method: 'POST', body: values }); tickets.reload(); }}>
            <Field label="Topik" name="topic" required maxLength={120} />
            <TextArea label="Cerita atau pengaduan" name="message" required maxLength={3000} />
          </Form>
        </Panel>
      )}
      <Status loading={tickets.loading} error={tickets.error} empty={tickets.data?.length === 0 ? 'Belum ada pesan.' : undefined} />
      <ul className="grid gap-3">
        {tickets.data?.map((ticket) => (
          <li key={ticket.id} className="rounded-xl border bg-card p-4 shadow-sm">
            <h2 className="font-bold break-words">{ticket.topic}</h2>
            {admin && <p className="text-sm text-muted-foreground">{ticket.student.fullName} ({ticket.student.studentNumber})</p>}
            <p className="mt-2 text-sm break-words whitespace-pre-line">{ticket.message}</p>
            <PostedOn at={ticket.createdAt} className="mt-2 text-xs" />
            {ticket.reply ? (
              <p className="mt-3 rounded-lg bg-[#eef3fd] p-3 text-sm break-words whitespace-pre-line"><strong>Balasan sekolah:</strong>{'\n'}{ticket.reply}</p>
            ) : admin ? (
              <div className="mt-3">
                <Form submit="Kirim balasan" onSubmit={async (values) => { await api(`/counseling-tickets/${ticket.id}/reply`, { method: 'POST', body: values }); tickets.reload(); }}>
                  <TextArea label="Balasan" name="reply" required maxLength={3000} rows={3} />
                </Form>
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Menunggu balasan.</p>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
