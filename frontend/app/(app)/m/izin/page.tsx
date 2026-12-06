'use client';

import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { formatDate } from '@/components/bulletin';
import { FileField, FileLink } from '@/components/files';
import { ConfirmButton, Field, Form, PageTitle, Panel, Select, Status, TextArea } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, useApi } from '@/lib/api';
import { type LeaveKind, statusText } from '@/lib/attendance';

const reviewText = { PENDING: 'Menunggu', APPROVED: 'Disetujui', REJECTED: 'Ditolak', CANCELLED: 'Dibatalkan' };

interface Notice {
  id: string;
  studentName: string;
  studentNumber: string;
  className: string | null;
  kind: LeaveKind;
  startDate: string;
  endDate: string;
  reason: string;
  status: keyof typeof reviewText;
  reviewNote: string | null;
  file: { id: string; name: string } | null;
  canReview: boolean;
  canCancel: boolean;
  canWithdraw: boolean;
}

const short = (date: string) => formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' });

export default function LeaveRequests() {
  const role = useSession().me.membership?.role;
  const staff = role === 'SCHOOL_ADMIN' || role === 'TEACHER';
  const [status, setStatus] = useState('');
  const students = useApi<{ id: string; fullName: string; studentNumber: string }[]>(role ? '/leave-requests/students' : null);
  const notices = useApi<Notice[]>(role ? `/leave-requests${status ? `?status=${status}` : ''}` : null);
  if (!role) return <Status error="Anda tidak memiliki akses ke halaman ini." />;

  return (
    <>
      <PageTitle
        title="Sakit & Izin"
        description={
          staff
            ? 'Wali kelas atau admin memutuskan pengajuan. Yang Anda catat sendiri langsung berlaku.'
            : 'Kirim pemberitahuan sakit atau izin. Wali kelas yang memutuskan.'
        }
      />
      <Panel title={staff ? 'Catat sakit atau izin' : 'Ajukan sakit atau izin'}>
        <Status
          loading={students.loading}
          error={students.error}
          empty={students.data?.length === 0 ? (staff ? 'Hanya wali kelas dan admin yang dapat mencatat untuk siswa.' : 'Belum ada data siswa yang terhubung.') : undefined}
        />
        {!!students.data?.length && (
          <Form
            submit={staff ? 'Simpan' : 'Kirim pengajuan'}
            onSubmit={async (values) => {
              await api('/leave-requests', { method: 'POST', body: { ...values, endDate: values.endDate ?? values.startDate } });
              notices.reload();
            }}
          >
            <Select label="Siswa" name="studentId" required defaultValue={students.data.length === 1 ? students.data[0].id : ''}>
              {students.data.length > 1 && <option value="" disabled>Pilih siswa</option>}
              {students.data.map((item) => <option key={item.id} value={item.id}>{item.fullName} ({item.studentNumber})</option>)}
            </Select>
            <Select label="Jenis" name="kind" defaultValue="SICK">
              <option value="SICK">{statusText.SICK}</option>
              <option value="EXCUSED">{statusText.EXCUSED}</option>
            </Select>
            <Field label="Mulai tanggal" type="date" name="startDate" required />
            <Field label="Sampai tanggal (kosong = satu hari)" type="date" name="endDate" />
            <TextArea label="Alasan" name="reason" required maxLength={500} rows={3} />
            <FileField label="Surat dokter atau surat izin (opsional)" name="fileId" purpose="LEAVE_NOTE" />
          </Form>
        )}
      </Panel>

      <div className="w-48">
        <Select label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Semua</option>
          {Object.entries(reviewText).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
      </div>
      <Status loading={notices.loading} error={notices.error} empty={notices.data?.length === 0 ? 'Belum ada pengajuan.' : undefined} />
      <ul className="grid gap-3">
        {notices.data?.map((notice) => (
          <li key={notice.id} className="grid gap-2 rounded-xl border bg-card p-4 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{notice.studentName}</span>
              <span className="text-muted-foreground">{notice.studentNumber}{notice.className ? ` · ${notice.className}` : ''}</span>
              <Badge variant={notice.status === 'REJECTED' ? 'destructive' : notice.status === 'APPROVED' ? 'default' : 'secondary'} className="ml-auto">
                {reviewText[notice.status]}
              </Badge>
            </p>
            <p>
              <b>{statusText[notice.kind]}</b> · {short(notice.startDate)}{notice.endDate !== notice.startDate && ` s.d. ${short(notice.endDate)}`}
            </p>
            <p className="break-words whitespace-pre-line">{notice.reason}</p>
            {notice.reviewNote && <p className="text-muted-foreground">Catatan sekolah: {notice.reviewNote}</p>}
            {notice.file && <p><FileLink id={notice.file.id} name={notice.file.name} /></p>}
            {notice.canReview && <Review id={notice.id} onDone={notices.reload} />}
            {notice.canCancel && (
              <ConfirmButton
                label="Batalkan persetujuan"
                yes="Ya, batalkan"
                onConfirm={async () => {
                  await api(`/leave-requests/${notice.id}/cancel`, { method: 'POST', body: {} });
                  notices.reload();
                }}
              />
            )}
            {notice.canWithdraw && (
              <ConfirmButton
                label="Tarik pengajuan"
                yes="Ya, tarik"
                onConfirm={async () => {
                  await api(`/leave-requests/${notice.id}`, { method: 'DELETE' });
                  notices.reload();
                }}
              />
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function Review({ id, onDone }: { id: string; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function decide(approve: boolean) {
    setBusy(true);
    setError('');
    try {
      await api(`/leave-requests/${id}/review`, { method: 'POST', body: { approve, note: note.trim() || undefined } });
      onDone();
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input aria-label="Catatan keputusan" placeholder="Catatan (opsional)" maxLength={300} className="max-w-xs" value={note} onChange={(event) => setNote(event.target.value)} />
      <Button type="button" size="sm" disabled={busy} onClick={() => decide(true)}>Setujui</Button>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => decide(false)}>Tolak</Button>
      {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
    </div>
  );
}
