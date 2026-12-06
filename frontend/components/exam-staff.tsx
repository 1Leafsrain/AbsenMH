'use client';

// What the author or an administrator sees of one exam: results, live supervision and essay marking.
import { useEffect, useState } from 'react';
import { Field, Form, Select, Status } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, useApi } from '@/lib/api';

interface Person {
  studentId: string;
  fullName: string;
  studentNumber: string;
}

export function Results({ examId }: { examId: string }) {
  const { data, loading, error } = useApi<{
    rows: (Person & { submitted: boolean; score: number | null; correct: number | null; total: number | null; essaysWaiting?: number; collected?: boolean })[];
  }>(`/exams/${examId}/results`);
  return (
    <div className="mt-3 overflow-x-auto">
      <Status loading={loading} error={error} />
      {data && (
        <Table>
          <TableHeader>
            <TableRow><TableHead>NIS</TableHead><TableHead>Nama</TableHead><TableHead>Pilihan ganda benar</TableHead><TableHead>Nilai</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((row) => (
              <TableRow key={row.studentId}>
                <TableCell>{row.studentNumber}</TableCell>
                <TableCell>{row.fullName}{row.collected && ' (dikumpulkan paksa)'}</TableCell>
                <TableCell>{row.submitted ? `${row.correct} dari ${row.total} soal` : '-'}</TableCell>
                <TableCell>{!row.submitted ? 'Belum mengumpulkan' : (row.score ?? `${row.essaysWaiting} esai belum dinilai`)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {data && data.rows.some((row) => row.submitted) && <ToGrades examId={examId} />}
    </div>
  );
}

/** Copies the finished scores into one component of the grade book. Different grades are replaced only on request. */
function ToGrades({ examId }: { examId: string }) {
  const [component, setComponent] = useState('MIDTERM');
  const [semester, setSemester] = useState('1');
  const [state, setState] = useState<{ busy?: boolean; message?: string; error?: string; canOverwrite?: boolean }>({});

  async function send(overwrite: boolean) {
    setState({ busy: true });
    try {
      const { data: done } = await api<{ written: number; waiting: number; replaced: number }>(`/exams/${examId}/to-grades`, {
        method: 'POST',
        body: { component, semester: Number(semester), overwrite },
      });
      const parts = [`${done.written} nilai disimpan`, done.replaced ? `${done.replaced} menggantikan nilai lama` : '', done.waiting ? `${done.waiting} siswa dilewati karena esainya belum dinilai` : ''];
      setState({ message: `${parts.filter(Boolean).join(', ')}.` });
    } catch (failure) {
      const message = (failure as Error).message;
      setState({ error: message, canOverwrite: message.includes('menimpa') });
    }
  }

  return (
    <div className="mt-4 grid gap-3 border-t pt-3 text-sm">
      <p className="font-semibold">Masukkan ke buku nilai</p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-40">
          <Select label="Komponen" value={component} onChange={(event) => setComponent(event.target.value)}>
            <option value="ASSIGNMENT">Tugas</option>
            <option value="MIDTERM">UTS</option>
            <option value="FINAL">UAS</option>
          </Select>
        </div>
        <div className="w-32">
          <Select label="Semester" value={semester} onChange={(event) => setSemester(event.target.value)}>
            <option value="1">1</option>
            <option value="2">2</option>
          </Select>
        </div>
        <Button type="button" size="sm" disabled={state.busy} onClick={() => send(false)}>Masukkan ke nilai</Button>
        {state.canOverwrite && <Button type="button" size="sm" variant="destructive" disabled={state.busy} onClick={() => send(true)}>Timpa nilai yang berbeda</Button>}
      </div>
      {state.message && <p role="status" className="font-semibold text-green-700">{state.message}</p>}
      {state.error && <p role="alert" className="text-destructive">{state.error}</p>}
    </div>
  );
}

const stateLabel = { NOT_STARTED: 'Belum membuka', WORKING: 'Mengerjakan', SUBMITTED: 'Selesai' };

export function Monitor({ examId, onChange }: { examId: string; onChange: () => void }) {
  const { data, loading, error, reload } = useApi<{
    total: number;
    over: boolean;
    rows: (Person & { status: keyof typeof stateLabel; answered: number; leaveCount: number; lastSeenAt: string | null; collected: boolean })[];
  }>(`/exams/${examId}/monitor`);

  useEffect(() => {
    const timer = setInterval(reload, 15_000);
    return () => clearInterval(timer);
  }, [reload]);

  const unsent = data?.rows.filter((row) => row.status === 'WORKING').length ?? 0;
  return (
    <div className="mt-3 grid gap-2">
      <Status loading={loading} error={error} />
      {data && (
        <>
          <p className="text-xs text-muted-foreground">
            Diperbarui tiap 15 detik. &quot;Keluar halaman&quot; hanya petunjuk: tidak membuktikan kecurangan, dan tidak melihat perangkat lain.
          </p>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow><TableHead>Siswa</TableHead><TableHead>Keadaan</TableHead><TableHead>Terjawab</TableHead><TableHead>Keluar halaman</TableHead><TableHead>Aktif terakhir</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map((row) => (
                  <TableRow key={row.studentId}>
                    <TableCell>{row.fullName}</TableCell>
                    <TableCell><Badge variant="secondary">{stateLabel[row.status]}</Badge></TableCell>
                    <TableCell>{row.answered} / {data.total}</TableCell>
                    <TableCell className={row.leaveCount ? 'font-bold text-destructive' : undefined}>{row.leaveCount}x</TableCell>
                    <TableCell>{row.lastSeenAt ? new Date(row.lastSeenAt).toLocaleTimeString('id-ID') : '-'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {data.over && unsent > 0 && (
            <Button
              type="button"
              className="w-fit"
              onClick={async () => {
                await api(`/exams/${examId}/collect`, { method: 'POST', body: {} }).catch((failure: Error) => window.alert(failure.message));
                reload();
                onChange();
              }}
            >
              Kumpulkan jawaban tersimpan dari {unsent} siswa
            </Button>
          )}
        </>
      )}
    </div>
  );
}

export function Essays({ examId }: { examId: string }) {
  const { data, loading, error, reload } = useApi<{
    rows: { attemptId: string; fullName: string; studentNumber: string; essays: { questionId: string; prompt: string; answer: string; score: number | null }[] }[];
  }>(`/exams/${examId}/essays`);
  return (
    <div className="mt-3 grid gap-3">
      <Status loading={loading} error={error} empty={data?.rows.length === 0 ? 'Belum ada jawaban esai.' : undefined} />
      {data?.rows.map((row) => (
        <div key={row.attemptId} className="grid gap-3 rounded-lg bg-muted/60 p-3">
          <p className="font-semibold">{row.fullName} ({row.studentNumber})</p>
          {row.essays.map((essay) => (
            <div key={essay.questionId} className="grid gap-1 text-sm">
              <p className="font-medium break-words whitespace-pre-line">{essay.prompt}</p>
              <p className="rounded-lg border bg-card p-2 break-words whitespace-pre-line">{essay.answer}</p>
              <Form
                submit={essay.score === null ? 'Simpan nilai' : 'Ubah nilai'}
                onSubmit={async ({ score }) => {
                  await api(`/exams/${examId}/essay-scores`, {
                    method: 'PUT',
                    body: { attemptId: row.attemptId, questionId: essay.questionId, score: Number(score) },
                  });
                  reload();
                }}
              >
                <Field key={essay.score ?? 'new'} label="Nilai esai (0-100)" name="score" type="number" min={0} max={100} required defaultValue={essay.score ?? ''} />
              </Form>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
