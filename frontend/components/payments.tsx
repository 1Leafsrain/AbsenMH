'use client';

// Manual payment: the family pays outside the app, uploads the proof, and an officer checks it.
import { useState } from 'react';
import { formatDate, postedOn } from '@/components/bulletin';
import { FileField, FileLink } from '@/components/files';
import { ConfirmButton, Field, Form, Panel, Status, TextArea } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';
import { rupiah } from '@/lib/school';

export interface Bill {
  id: string;
  title: string;
  amount: number;
  dueDate: string;
  status: 'UNPAID' | 'PAID';
  paidAt: string | null;
  paidNote: string | null;
  student: { fullName: string; studentNumber: string };
  confirmation: {
    id: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    note: string | null;
    reviewNote: string | null;
    fileId: string;
    createdAt: string;
  } | null;
}

export function PaymentInfo({ admin }: { admin: boolean }) {
  const { data, loading, error, reload } = useApi<{ paymentInfo: string | null }>('/settings/payment');
  const [editing, setEditing] = useState(false);
  return (
    <Panel title="Cara pembayaran">
      <Status loading={loading} error={error} />
      {data && !editing && (
        <p className="text-sm break-words whitespace-pre-line">{data.paymentInfo ?? 'Belum ada petunjuk pembayaran. Hubungi petugas sekolah.'}</p>
      )}
      {data && admin && !editing && (
        <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => setEditing(true)}>Ubah petunjuk</Button>
      )}
      {data && editing && (
        <>
          <Form
            submit="Simpan petunjuk"
            onSubmit={async (values) => {
              await api('/settings/payment', { method: 'PUT', body: values });
              setEditing(false);
              reload();
            }}
          >
            <TextArea label="Petunjuk untuk keluarga siswa" name="paymentInfo" maxLength={1000} defaultValue={data.paymentInfo ?? ''} />
          </Form>
          <Button type="button" variant="ghost" className="mt-2" onClick={() => setEditing(false)}>Batal</Button>
        </>
      )}
    </Panel>
  );
}

const proofLink = (fileId: string) => <FileLink id={fileId} name="Lihat bukti" />;

/** What a student or guardian sees under an unpaid bill. */
export function SendProof({ bill, onSent }: { bill: Bill; onSent: () => void }) {
  const [open, setOpen] = useState(false);
  const last = bill.confirmation;
  if (last?.status === 'PENDING') {
    return (
      <div className="mt-2 grid gap-1 text-sm">
        <p className="font-semibold">Bukti dikirim {postedOn(last.createdAt)}, menunggu diperiksa petugas.</p>
        {proofLink(last.fileId)}
      </div>
    );
  }
  return (
    <div className="mt-2 grid gap-2">
      {last?.status === 'REJECTED' && <p className="text-sm font-semibold text-destructive">Bukti sebelumnya ditolak: {last.reviewNote}</p>}
      <Button type="button" size="sm" variant="outline" className="w-fit" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Tutup' : 'Kirim bukti pembayaran'}
      </Button>
      {open && (
        <Form
          submit="Kirim bukti"
          onSubmit={async (values) => {
            await api(`/bills/${bill.id}/confirmations`, { method: 'POST', body: values });
            setOpen(false);
            onSent();
          }}
        >
          <FileField label="Foto atau PDF bukti" name="fileId" purpose="PAYMENT_PROOF" required />
          <Field label="Catatan (opsional)" name="note" maxLength={200} />
        </Form>
      )}
    </div>
  );
}

/** What an administrator sees under a bill with a proof waiting. */
export function ReviewProof({ confirmation, onDone }: { confirmation: NonNullable<Bill['confirmation']>; onDone: () => void }) {
  const [rejecting, setRejecting] = useState(false);
  const decide = async (decision: 'approve' | 'reject', body: object) => {
    await api(`/payment-confirmations/${confirmation.id}/${decision}`, { method: 'POST', body });
    onDone();
  };
  return (
    <div className="mt-2 grid gap-2 rounded-lg bg-muted/60 p-3 text-sm">
      <p className="font-semibold">Bukti pembayaran dikirim {postedOn(confirmation.createdAt)}</p>
      {confirmation.note && <p className="break-words">{confirmation.note}</p>}
      {proofLink(confirmation.fileId)}
      <p className="text-xs text-muted-foreground">Cocokkan dengan mutasi rekening sebelum menerima. Gambar bukti dapat dipalsukan.</p>
      <div className="flex flex-wrap items-center gap-2">
        <ConfirmButton label="Terima, tandai lunas" yes="Ya, dana sudah masuk" onConfirm={() => decide('approve', {})} />
        <Button type="button" size="sm" variant="ghost" aria-expanded={rejecting} onClick={() => setRejecting(!rejecting)}>Tolak</Button>
      </div>
      {rejecting && (
        <Form submit="Tolak bukti" onSubmit={(values) => decide('reject', values)}>
          <Field label="Alasan penolakan" name="note" required maxLength={200} />
        </Form>
      )}
    </div>
  );
}

export function Receipt({ bill, school, onClose }: { bill: Bill; school: string; onClose: () => void }) {
  const lines = [
    ['Nomor', bill.id.slice(0, 8).toUpperCase()],
    ['Nama siswa', `${bill.student.fullName} (${bill.student.studentNumber})`],
    ['Pembayaran', bill.title],
    ['Jumlah', rupiah(bill.amount)],
    ['Jatuh tempo', formatDate(bill.dueDate)],
    ['Dilunasi', bill.paidAt ? postedOn(bill.paidAt) : '-'],
    ['Keterangan', bill.paidNote ?? '-'],
  ];
  return (
    <>
      <article className="grid max-w-lg gap-3 rounded-xl border bg-card p-5">
        <h2 className="text-center text-lg font-bold">Kuitansi Pembayaran</h2>
        <p className="text-center font-semibold">{school}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {lines.map(([label, value]) => (
            <div key={label} className="col-span-2 grid grid-cols-subgrid">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-10 text-right text-sm">Petugas: ........................</p>
      </article>
      <div className="flex gap-2 print:hidden">
        <Button type="button" onClick={() => window.print()}>Cetak</Button>
        <Button type="button" variant="ghost" onClick={onClose}>Kembali ke tagihan</Button>
      </div>
    </>
  );
}
