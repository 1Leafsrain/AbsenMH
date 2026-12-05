'use client';

import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { formatDate } from '@/components/bulletin';
import { type Bill, PaymentInfo, Receipt, ReviewProof, SendProof } from '@/components/payments';
import { ConfirmButton, Field, Form, PageTitle, Panel, Select, Status } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';
import { type Options, rupiah } from '@/lib/school';

export default function Finance() {
  const membership = useSession().me.membership;
  const role = membership?.role;
  const admin = role === 'SCHOOL_ADMIN';
  const allowed = admin || role === 'STUDENT' || role === 'GUARDIAN';
  const [status, setStatus] = useState('');
  const [receipt, setReceipt] = useState<Bill>();
  const bills = useApi<Bill[]>(allowed ? `/bills${status ? `?status=${status}` : ''}` : null);
  if (!allowed) return <Status error="Anda tidak memiliki akses ke halaman ini." />;
  if (receipt) return <Receipt bill={receipt} school={membership!.schoolName} onClose={() => setReceipt(undefined)} />;
  const unpaid = bills.data?.filter((bill) => bill.status === 'UNPAID').reduce((sum, bill) => sum + bill.amount, 0) ?? 0;

  return (
    <>
      <PageTitle
        title={admin ? 'Keuangan' : 'Administrasi'}
        description="Pembayaran dilakukan di luar aplikasi. Keluarga siswa mengirim bukti, petugas sekolah memeriksa dan menandai lunas."
      />
      <PaymentInfo admin={admin} />
      {admin && <NewBills onCreated={bills.reload} />}
      <div className="flex flex-wrap items-end gap-4">
        <div className="w-48">
          <Select label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Semua</option>
            <option value="UNPAID">Belum lunas</option>
            <option value="PAID">Lunas</option>
          </Select>
        </div>
        {bills.data && <p className="pb-1 text-sm font-semibold">Belum lunas pada daftar ini: {rupiah(unpaid)}</p>}
      </div>
      <Status loading={bills.loading} error={bills.error} empty={bills.data?.length === 0 ? 'Tidak ada tagihan.' : undefined} />
      {bills.data?.length === 200 && <p className="text-sm text-muted-foreground">Menampilkan 200 tagihan pertama.</p>}
      <ul className="grid gap-3">
        {bills.data?.map((bill) => (
          <li key={bill.id} className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-auto font-bold break-words">{bill.title}</h2>
              <p className="font-bold">{rupiah(bill.amount)}</p>
              <Badge variant="secondary">{bill.status === 'PAID' ? 'Lunas' : 'Belum lunas'}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {bill.student.fullName} ({bill.student.studentNumber}) | Jatuh tempo {formatDate(bill.dueDate)}
              {bill.paidNote && ` | ${bill.paidNote}`}
            </p>
            {bill.status === 'UNPAID' && !admin && <SendProof bill={bill} onSent={bills.reload} />}
            {admin && bill.confirmation?.status === 'PENDING' && <ReviewProof confirmation={bill.confirmation} onDone={bills.reload} />}
            {bill.status === 'PAID' && (
              <div className="mt-2 flex justify-end">
                <Button type="button" size="sm" variant="outline" onClick={() => setReceipt(bill)}>Kuitansi</Button>
              </div>
            )}
            {admin && (
              <div className="mt-2 flex flex-wrap justify-end gap-2">
                {bill.status === 'UNPAID' ? (
                  <>
                    <Button type="button" size="sm" onClick={async () => { await api(`/bills/${bill.id}/pay`, { method: 'POST', body: {} }).catch((failure: Error) => window.alert(failure.message)); bills.reload(); }}>Tandai lunas</Button>
                    <ConfirmButton label="Hapus" onConfirm={async () => { await api(`/bills/${bill.id}`, { method: 'DELETE' }); bills.reload(); }} />
                  </>
                ) : (
                  <ConfirmButton label="Batalkan lunas" yes="Ya, batalkan" onConfirm={async () => { await api(`/bills/${bill.id}/unpay`, { method: 'POST', body: {} }); bills.reload(); }} />
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function NewBills({ onCreated }: { onCreated: () => void }) {
  const options = useApi<Options>('/options');
  const [target, setTarget] = useState<'classId' | 'studentId'>('classId');
  const choices = target === 'classId' ? options.data?.classes : options.data?.students;
  return (
    <Panel title="Buat tagihan">
      <Status error={options.error} />
      <Form
        submit="Buat tagihan"
        onSubmit={async ({ amount, ...values }) => {
          await api('/bills', { method: 'POST', body: { ...values, amount: Number(amount) } });
          onCreated();
        }}
      >
        <Select label="Untuk" value={target} onChange={(event) => setTarget(event.target.value as 'classId' | 'studentId')}>
          <option value="classId">Seluruh siswa aktif satu kelas</option>
          <option value="studentId">Satu siswa</option>
        </Select>
        <Select key={target} label={target === 'classId' ? 'Kelas' : 'Siswa'} name={target} required>
          {choices?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select>
        <Field label="Nama tagihan" name="title" required maxLength={150} placeholder="SPP Januari" />
        <Field label="Jumlah (rupiah)" name="amount" type="number" min={1} required />
        <Field label="Jatuh tempo" name="dueDate" type="date" required />
      </Form>
    </Panel>
  );
}
