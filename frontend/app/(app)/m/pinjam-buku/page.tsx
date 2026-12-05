'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { formatDate } from '@/components/bulletin';
import { ConfirmButton, Field, Form, PageTitle, Select, Status } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { api, useApi } from '@/lib/api';

const statusText = {
  REQUESTED: 'Diajukan',
  BORROWED: 'Dipinjam',
  RETURNED: 'Dikembalikan',
  REJECTED: 'Ditolak',
  CANCELLED: 'Dibatalkan',
};

interface Loan {
  id: string;
  status: keyof typeof statusText;
  requestedAt: string;
  borrowedOn: string | null;
  dueDate: string | null;
  returnedOn: string | null;
  overdue: boolean;
  book: { title: string };
  student: { fullName: string; studentNumber: string };
}

export default function Loans() {
  const role = useSession().me.membership?.role;
  const admin = role === 'SCHOOL_ADMIN';
  const allowed = admin || role === 'STUDENT' || role === 'GUARDIAN';
  const [status, setStatus] = useState('');
  const loans = useApi<Loan[]>(allowed ? `/book-loans${status ? `?status=${status}` : ''}` : null);
  if (!allowed) return <Status error="Anda tidak memiliki akses ke halaman ini." />;

  const act = async (path: string, body: object = {}) => {
    await api(path, { method: 'POST', body });
    loans.reload();
  };

  return (
    <>
      <PageTitle title="Peminjaman Buku" description="Buku cetak diserahkan dan dikembalikan di perpustakaan. Aplikasi hanya mencatatnya." />
      <p className="text-sm"><Link href="/m/e-perpus" className="font-semibold text-primary hover:underline">Buka daftar buku</Link></p>
      <div className="w-48">
        <Select label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Semua</option>
          {Object.entries(statusText).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
      </div>
      <Status loading={loans.loading} error={loans.error} empty={loans.data?.length === 0 ? 'Belum ada peminjaman.' : undefined} />
      <ul className="grid gap-3">
        {loans.data?.map((loan) => (
          <li key={loan.id} className="grid gap-2 rounded-xl border bg-card p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-auto font-bold break-words">{loan.book.title}</h2>
              {loan.overdue && <Badge variant="destructive">Terlambat</Badge>}
              <Badge variant="secondary">{statusText[loan.status]}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {loan.student.fullName} ({loan.student.studentNumber})
              {loan.borrowedOn && ` | Dipinjam ${formatDate(loan.borrowedOn)}`}
              {loan.dueDate && loan.status === 'BORROWED' && ` | Kembali paling lambat ${formatDate(loan.dueDate)}`}
              {loan.returnedOn && ` | Kembali ${formatDate(loan.returnedOn)}`}
            </p>
            {admin && loan.status === 'REQUESTED' && (
              <>
                <Form submit="Setujui dan serahkan" onSubmit={(values) => act(`/book-loans/${loan.id}/approve`, values)}>
                  <Field label="Tanggal harus kembali" name="dueDate" type="date" required />
                </Form>
                <div className="flex justify-end"><ConfirmButton label="Tolak" yes="Ya, tolak" onConfirm={() => act(`/book-loans/${loan.id}/reject`)} /></div>
              </>
            )}
            {admin && loan.status === 'BORROWED' && (
              <div className="flex justify-end"><ConfirmButton label="Terima kembali" yes="Ya, sudah kembali" onConfirm={() => act(`/book-loans/${loan.id}/return`)} /></div>
            )}
            {role === 'STUDENT' && loan.status === 'REQUESTED' && (
              <div className="flex justify-end"><ConfirmButton label="Batalkan pengajuan" yes="Ya, batalkan" onConfirm={() => act(`/book-loans/${loan.id}/cancel`)} /></div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
