'use client';

// Handing in assignments, borrowing books, ordering food and opening the public admission form.
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { postedOn } from '@/components/bulletin';
import { FileField, FileLink } from '@/components/files';
import type { RowContext } from '@/components/resource-page';
import { Field, Form, Panel, Select, Status, TextArea } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, type FileInfo, useApi } from '@/lib/api';
import { type Options, rupiah } from '@/lib/school';
import type { Role } from '@/lib/types';

/** Content is only built, and its data only fetched, once opened. */
function Disclosure({ label, children }: { label: string; children: () => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid gap-2">
      <Button type="button" size="sm" variant="outline" className="w-fit" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Tutup' : label}
      </Button>
      {open && children()}
    </div>
  );
}

// Assignments --------------------------------------------------------------------

interface Submission {
  id: string;
  text: string | null;
  fileId: string | null;
  file: FileInfo | null;
  submittedAt: string;
  score: number | null;
  feedback: string | null;
  late?: boolean;
}

function Answer({ submission }: { submission: Submission }) {
  return (
    <div className="grid gap-1 text-sm">
      <p className="text-xs text-muted-foreground">
        Dikumpulkan {postedOn(submission.submittedAt)}
        {submission.late && ' (terlambat)'}
      </p>
      {submission.text && <p className="break-words whitespace-pre-line">{submission.text}</p>}
      {submission.file && <FileLink id={submission.file.id} name={submission.file.name} />}
      {submission.score !== null && (
        <p className="font-semibold text-green-700">
          Nilai {submission.score}
          {submission.feedback && ` – ${submission.feedback}`}
        </p>
      )}
    </div>
  );
}

export function Assignment({ row, context }: { row: any; context: RowContext }) {
  if (row.manages) {
    return (
      <Disclosure label={`Lihat pengumpulan (${row.submissionCount})`}>
        {() => <SubmissionList materialId={row.id} />}
      </Disclosure>
    );
  }
  if (context.role === 'GUARDIAN') {
    return <Disclosure label="Lihat pengumpulan anak">{() => <ChildSubmissions materialId={row.id} />}</Disclosure>;
  }
  if (context.role !== 'STUDENT') return null;
  const mine: Submission | null = row.mySubmission;
  return (
    <div className="grid gap-2 rounded-lg bg-muted/60 p-3">
      {mine ? <Answer submission={mine} /> : <p className="text-sm font-semibold">Belum dikumpulkan.</p>}
      {mine?.score == null && (
        <Disclosure label={mine ? 'Ganti jawaban' : 'Kumpulkan tugas'}>
          {() => (
            <Form
              key={mine?.submittedAt ?? 'new'}
              submit="Kirim jawaban"
              onSubmit={async (values) => {
                await api(`/materials/${row.id}/submission`, { method: 'PUT', body: values });
                context.reload();
              }}
            >
              <TextArea label="Jawaban" name="text" maxLength={10000} defaultValue={mine?.text ?? ''} />
              <FileField label="Berkas jawaban (opsional)" name="fileId" purpose="SUBMISSION" current={mine?.file} />
            </Form>
          )}
        </Disclosure>
      )}
    </div>
  );
}

function ChildSubmissions({ materialId }: { materialId: string }) {
  const { data, loading, error } = useApi<(Submission & { materialId: string; studentName: string })[]>('/submissions');
  const found = data?.filter((row) => row.materialId === materialId) ?? [];
  if (!data) return <Status loading={loading} error={error} />;
  if (!found.length) return <p className="text-sm text-muted-foreground">Anak Anda belum mengumpulkan.</p>;
  return (
    <>
      {found.map((row) => (
        <div key={row.id} className="rounded-lg bg-muted/60 p-3">
          <p className="text-sm font-semibold">{row.studentName}</p>
          <Answer submission={row} />
        </div>
      ))}
    </>
  );
}

function SubmissionList({ materialId }: { materialId: string }) {
  const { data, loading, error, reload } = useApi<{ rows: { studentId: string; fullName: string; studentNumber: string; submission: Submission | null }[] }>(
    `/materials/${materialId}/submissions`,
  );
  return (
    <>
      <Status loading={loading} error={error} empty={data?.rows.length === 0 ? 'Belum ada siswa di kelas ini.' : undefined} />
      <ul className="grid gap-2">
        {data?.rows.map((row) => (
          <li key={row.studentId} className="grid gap-2 rounded-lg bg-muted/60 p-3">
            <p className="text-sm font-semibold">{row.fullName} ({row.studentNumber})</p>
            {row.submission ? (
              <>
                <Answer submission={row.submission} />
                <Form
                  submit="Simpan nilai"
                  onSubmit={async ({ score, ...values }) => {
                    await api(`/submissions/${row.submission!.id}/grade`, { method: 'POST', body: { ...values, score: Number(score) } });
                    reload();
                  }}
                >
                  <Field label="Nilai (0-100)" name="score" type="number" min={0} max={100} required defaultValue={row.submission.score ?? ''} />
                  <Field label="Catatan (opsional)" name="feedback" maxLength={2000} defaultValue={row.submission.feedback ?? ''} />
                </Form>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Belum mengumpulkan.</p>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

// Books ----------------------------------------------------------------------------

export function BookLending({ row, context }: { row: any; context: RowContext }) {
  const [error, setError] = useState('');
  if (!row.copies) return null;

  async function act(path: string) {
    setError('');
    try {
      await api(path, { method: 'POST', body: {} });
      context.reload();
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  return (
    <div className="grid gap-2">
      {context.role === 'STUDENT' &&
        (row.myLoan ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{row.myLoan.status === 'BORROWED' ? 'Sedang Anda pinjam' : 'Menunggu persetujuan'}</Badge>
            {row.myLoan.status === 'REQUESTED' && (
              <Button type="button" size="sm" variant="ghost" onClick={() => act(`/book-loans/${row.myLoan.id}/cancel`)}>Batalkan</Button>
            )}
          </div>
        ) : (
          <Button type="button" size="sm" className="w-fit" onClick={() => act(`/books/${row.id}/borrow`)}>Ajukan pinjam</Button>
        ))}
      {context.canWrite && row.available > 0 && (
        <Disclosure label="Pinjamkan ke siswa">{() => <Lend bookId={row.id} onDone={context.reload} />}</Disclosure>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

function Lend({ bookId, onDone }: { bookId: string; onDone: () => void }) {
  const options = useApi<Options>('/options');
  return (
    <Form
      submit="Pinjamkan"
      onSubmit={async (values) => {
        await api(`/books/${bookId}/lend`, { method: 'POST', body: values });
        onDone();
      }}
    >
      <Select label="Siswa" name="studentId" required>
        {options.data?.students.map((student) => <option key={student.id} value={student.id}>{student.name}</option>)}
      </Select>
      <Field label="Tanggal harus kembali" name="dueDate" type="date" required />
    </Form>
  );
}

// Canteen ----------------------------------------------------------------------------

export function CanteenOrderForm({ role }: { role: Role }) {
  const allowed = role === 'STUDENT' || role === 'TEACHER';
  const menu = useApi<{ id: string; name: string; price: number; available: boolean; stock: number | null }[]>(allowed ? '/canteen-items' : null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [sent, setSent] = useState('');
  const available = menu.data?.filter((item) => item.available && item.stock !== 0) ?? [];
  const chosen = available.filter((item) => quantities[item.id] > 0);
  const total = chosen.reduce((sum, item) => sum + item.price * quantities[item.id], 0);

  return (
    <>
      <p className="text-sm">
        <Link href="/m/pesanan-kantin" className="font-semibold text-primary hover:underline">
          {role === 'SCHOOL_ADMIN' ? 'Kelola pesanan masuk' : 'Lihat pesanan'}
        </Link>
      </p>
      {allowed && (
        <Panel title="Pesan makanan">
          <Status loading={menu.loading} error={menu.error} empty={menu.data && !available.length ? 'Belum ada menu yang tersedia.' : undefined} />
          {available.length > 0 && (
            <Form
              submit={total ? `Pesan (${rupiah(total)})` : 'Pesan'}
              onSubmit={async ({ note }) => {
                if (!chosen.length) throw new Error('Isi jumlah pada minimal satu menu.');
                await api('/canteen-orders', {
                  method: 'POST',
                  body: { note, items: chosen.map((item) => ({ itemId: item.id, quantity: quantities[item.id] })) },
                });
                setQuantities({});
                setSent('Pesanan terkirim. Bayar tunai saat mengambil.');
              }}
            >
              {available.map((item) => (
                <Field
                  key={item.id}
                  label={`${item.name} – ${rupiah(item.price)}${item.stock === null ? '' : ` (sisa ${item.stock})`}`}
                  type="number"
                  min={0}
                  max={Math.min(20, item.stock ?? 20)}
                  placeholder="0"
                  value={quantities[item.id] || ''}
                  onChange={(event) => {
                    setSent('');
                    setQuantities({ ...quantities, [item.id]: Math.trunc(Number(event.target.value)) });
                  }}
                />
              ))}
              <Field label="Catatan (opsional)" name="note" maxLength={200} />
            </Form>
          )}
          {sent && <p role="status" className="mt-2 text-sm font-semibold text-green-700">{sent}</p>}
        </Panel>
      )}
    </>
  );
}

// Admission ----------------------------------------------------------------------------

export function AdmissionSettings() {
  const { data, loading, error, reload } = useApi<{ code: string; ppdbOpen: boolean; ppdbNote: string | null }>('/settings/admission');
  return (
    <Panel title="Formulir pendaftaran publik">
      <Status loading={loading} error={error} />
      {data && (
        <div className="grid gap-3">
          {data.ppdbOpen ? (
            <p className="text-sm">
              Terbuka. Bagikan alamat{' '}
              <Link href={`/daftar/${data.code}`} className="font-semibold break-all text-primary hover:underline">/daftar/{data.code}</Link>
              . Formulir yang terisi tetap bisa dihapus oleh petugas.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Tertutup. Orang di luar sekolah tidak dapat mengirim pendaftaran.</p>
          )}
          <Form
            key={String(data.ppdbOpen) + data.ppdbNote}
            submit="Simpan"
            onSubmit={async ({ ppdbOpen, ...values }) => {
              await api('/settings/admission', { method: 'PUT', body: { ...values, ppdbOpen: ppdbOpen === 'yes' } });
              reload();
            }}
          >
            <Select label="Pendaftaran online" name="ppdbOpen" defaultValue={data.ppdbOpen ? 'yes' : 'no'}>
              <option value="no">Tutup</option>
              <option value="yes">Buka</option>
            </Select>
            <TextArea label="Keterangan untuk pendaftar (opsional)" name="ppdbNote" maxLength={1000} rows={3} defaultValue={data.ppdbNote ?? ''} />
          </Form>
        </div>
      )}
    </Panel>
  );
}
