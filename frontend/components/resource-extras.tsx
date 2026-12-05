'use client';

// Row actions that go beyond create, change and delete.
import { useState } from 'react';
import type { RowContext } from '@/components/resource-page';
import { ConfirmButton, Field, Form, Select, Status } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';
import type { Options } from '@/lib/school';

export function AcceptApplicant({ row, context }: { row: any; context: RowContext }) {
  if (row.status === 'ACCEPTED') return <p className="text-sm font-semibold text-green-700">Sudah menjadi siswa.</p>;
  return (
    <details>
      <summary className="cursor-pointer text-sm font-semibold text-primary">Terima sebagai siswa</summary>
      <div className="mt-2">
        <Form
          submit="Terima"
          onSubmit={async (values) => {
            await api(`/applicants/${row.id}/accept`, { method: 'POST', body: values });
            context.reload();
          }}
        >
          <Field label="NIS untuk siswa baru" name="studentNumber" required maxLength={30} />
        </Form>
      </div>
    </details>
  );
}

interface Candidate {
  id: string;
  name: string;
  statement: string | null;
  votes?: number;
}

export function Ballot({ row, context }: { row: any; context: RowContext }) {
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState('');
  const mayVote = context.role !== 'SCHOOL_ADMIN' && row.open && !row.voted;

  async function vote() {
    setError('');
    try {
      await api(`/elections/${row.id}/vote`, { method: 'POST', body: { candidateId: chosen } });
      context.reload();
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  return (
    <div className="grid gap-2">
      {row.candidates.length === 0 && <p className="text-sm text-muted-foreground">Belum ada kandidat.</p>}
      {row.candidates.map((candidate: Candidate) => (
        <div key={candidate.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-muted/60 px-3 py-2">
          {mayVote && <input type="radio" name={`election-${row.id}`} aria-label={`Pilih ${candidate.name}`} checked={chosen === candidate.id} onChange={() => setChosen(candidate.id)} />}
          <div className="mr-auto min-w-0">
            <p className="text-sm font-semibold break-words">{candidate.name}</p>
            {candidate.statement && <p className="text-xs break-words whitespace-pre-line">{candidate.statement}</p>}
          </div>
          {candidate.votes !== undefined && <p className="text-sm font-bold">{candidate.votes} suara</p>}
          {context.canWrite && !candidate.votes && (
            <ConfirmButton
              label="Hapus kandidat"
              onConfirm={async () => {
                await api(`/elections/${row.id}/candidates/${candidate.id}`, { method: 'DELETE' });
                context.reload();
              }}
            />
          )}
        </div>
      ))}
      {mayVote && (
        <>
          <p className="text-xs text-muted-foreground">Pilihan tidak dapat diubah. Nama pemilih tidak dihubungkan dengan pilihannya.</p>
          <Button type="button" className="w-fit" disabled={!chosen} onClick={vote}>Kirim suara</Button>
        </>
      )}
      {row.voted && <p className="text-sm font-semibold text-green-700">Anda sudah memilih.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {context.canWrite && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-primary">Tambah kandidat</summary>
          <div className="mt-2">
            <Form
              submit="Tambah"
              onSubmit={async (values) => {
                await api(`/elections/${row.id}/candidates`, { method: 'POST', body: values });
                context.reload();
              }}
            >
              <Field label="Nama kandidat" name="name" required maxLength={120} />
              <Field label="Visi singkat (opsional)" name="statement" maxLength={1000} />
            </Form>
          </div>
        </details>
      )}
    </div>
  );
}

export function Membership({ row, context }: { row: any; context: RowContext }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const staff = context.role === 'SCHOOL_ADMIN' || context.role === 'TEACHER';
  const members = useApi<{ studentId: string; fullName: string; studentNumber: string }[]>(staff && open ? `/extracurriculars/${row.id}/members` : null);
  const options = useApi<Options>(context.canWrite && open ? '/options' : null);

  async function change(method: 'POST' | 'DELETE') {
    setError('');
    try {
      await api(`/extracurriculars/${row.id}/members${method === 'DELETE' ? '/me' : ''}`, { method, body: method === 'POST' ? {} : undefined });
      context.reload();
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  return (
    <div className="grid gap-2">
      <p className="text-sm">{row.memberCount} anggota</p>
      {context.role === 'STUDENT' &&
        (row.joined ? (
          <Button type="button" variant="outline" className="w-fit" onClick={() => change('DELETE')}>Keluar dari kegiatan</Button>
        ) : (
          <Button type="button" className="w-fit" onClick={() => change('POST')}>Ikut kegiatan</Button>
        ))}
      {staff && (
        <Button type="button" variant="ghost" className="w-fit" onClick={() => setOpen(!open)}>{open ? 'Tutup anggota' : 'Lihat anggota'}</Button>
      )}
      {open && (
        <>
          <Status loading={members.loading} error={members.error} empty={members.data?.length === 0 ? 'Belum ada anggota.' : undefined} />
          <ul className="grid gap-1">
            {members.data?.map((member) => (
              <li key={member.studentId} className="flex items-center gap-2 text-sm">
                <span className="mr-auto">{member.fullName} ({member.studentNumber})</span>
                {context.canWrite && (
                  <ConfirmButton
                    label="Keluarkan"
                    yes="Ya, keluarkan"
                    onConfirm={async () => {
                      await api(`/extracurriculars/${row.id}/members/${member.studentId}`, { method: 'DELETE' });
                      members.reload();
                      context.reload();
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
          {context.canWrite && (
            <Form
              submit="Tambah anggota"
              onSubmit={async (values) => {
                await api(`/extracurriculars/${row.id}/members`, { method: 'POST', body: values });
                members.reload();
                context.reload();
              }}
            >
              <Select label="Siswa" name="studentId" required>
                {options.data?.students.map((student) => <option key={student.id} value={student.id}>{student.name}</option>)}
              </Select>
            </Form>
          )}
        </>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
