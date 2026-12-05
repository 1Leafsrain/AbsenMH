'use client';

import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { formatDate } from '@/components/bulletin';
import { type Paper, type Result, Sitting } from '@/components/exam-sitting';
import { Essays, Monitor, Results } from '@/components/exam-staff';
import { ConfirmButton, Field, Form, PageTitle, Panel, Select, Status } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';
import { clock, type Options } from '@/lib/school';

interface Exam {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  subjectId: string;
  classId: string;
  subject: { name: string };
  schoolClass: { name: string };
  questionCount: number;
  token?: string;
  attemptCount?: number;
  result?: Result | null;
}

export default function Exams() {
  const role = useSession().me.membership?.role;
  if (role === 'STUDENT') return <StudentExams />;
  if (role === 'SCHOOL_ADMIN' || role === 'TEACHER') return <StaffExams />;
  return <Status error="Anda tidak memiliki akses ke halaman ini." />;
}

const schedule = (exam: Exam) => `${formatDate(exam.date)} | ${clock(exam.startTime, exam.endTime)} | ${exam.questionCount} soal`;

const views = { monitor: 'Pantau', results: 'Hasil', essays: 'Nilai esai' };
type View = keyof typeof views;

function StaffExams() {
  const exams = useApi<Exam[]>('/exams');
  const [shown, setShown] = useState<{ id: string; view: View }>();
  return (
    <>
      <PageTitle title="Ujian" description="Jadwal, token, dan hasil. Bagikan token hanya di ruang ujian." />
      <NewExam onCreated={exams.reload} />
      <Status loading={exams.loading} error={exams.error} empty={exams.data?.length === 0 ? 'Belum ada ujian.' : undefined} />
      <ul className="grid gap-3">
        {exams.data?.map((exam) => (
          <li key={exam.id} className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-auto font-bold break-words">{exam.title}</h2>
              <Badge variant="secondary">{exam.subject.name}</Badge>
              <Badge variant="secondary">{exam.schoolClass.name}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">{schedule(exam)} | {exam.attemptCount} sudah mengumpulkan</p>
            <p className="mt-1 text-sm">Token ujian: <strong className="font-mono text-base tracking-widest">{exam.token}</strong></p>
            <div className="mt-2 flex flex-wrap justify-end gap-2">
              {(Object.keys(views) as View[]).map((view) => {
                const open = shown?.id === exam.id && shown.view === view;
                return (
                  <Button key={view} type="button" size="sm" variant={open ? 'default' : 'outline'} aria-expanded={open} onClick={() => setShown(open ? undefined : { id: exam.id, view })}>
                    {views[view]}
                  </Button>
                );
              })}
              {exam.attemptCount === 0 && (
                <ConfirmButton label="Hapus" onConfirm={async () => { await api(`/exams/${exam.id}`, { method: 'DELETE' }); exams.reload(); }} />
              )}
            </div>
            {shown?.id === exam.id && shown.view === 'results' && <Results examId={exam.id} />}
            {shown?.id === exam.id && shown.view === 'monitor' && <Monitor examId={exam.id} onChange={exams.reload} />}
            {shown?.id === exam.id && shown.view === 'essays' && <Essays examId={exam.id} />}
          </li>
        ))}
      </ul>
    </>
  );
}

function NewExam({ onCreated }: { onCreated: () => void }) {
  const options = useApi<Options>('/options');
  const [subjectId, setSubjectId] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const subject = subjectId || options.data?.subjects[0]?.id || '';
  const questions = useApi<{ id: string; prompt: string; gradeLevel: number; kind: 'CHOICE' | 'ESSAY' }[]>(subject ? `/questions?subjectId=${subject}&limit=100` : null);

  return (
    <Panel title="Buat ujian">
      <Status error={options.error} />
      <Form
        submit="Simpan ujian"
        onSubmit={async (values) => {
          if (!chosen.length) throw new Error('Pilih minimal satu soal.');
          await api('/exams', { method: 'POST', body: { ...values, subjectId: subject, questionIds: chosen } });
          setChosen([]);
          onCreated();
        }}
      >
        <Field label="Judul ujian" name="title" required maxLength={150} />
        <Select label="Mata pelajaran" value={subject} onChange={(event) => { setSubjectId(event.target.value); setChosen([]); }}>
          {options.data?.subjects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select>
        <Select label="Kelas" name="classId" required>
          {options.data?.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select>
        <Field label="Tanggal" name="date" type="date" required />
        <Field label="Jam mulai" name="startTime" type="time" required />
        <Field label="Jam selesai" name="endTime" type="time" required />
        <fieldset className="grid max-h-64 gap-1 overflow-y-auto rounded-lg border p-3 sm:col-span-2">
          <legend className="px-1 text-sm font-medium">Soal dari bank soal ({chosen.length} dipilih)</legend>
          <Status loading={!!subject && questions.loading} error={questions.error} empty={questions.data?.length === 0 ? 'Belum ada soal untuk mata pelajaran ini.' : undefined} />
          {questions.data?.map((question) => (
            <label key={question.id} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={chosen.includes(question.id)}
                onChange={(event) => setChosen(event.target.checked ? [...chosen, question.id] : chosen.filter((item) => item !== question.id))}
              />
              <span>Kelas {question.gradeLevel}{question.kind === 'ESSAY' && ', esai'}: {question.prompt}</span>
            </label>
          ))}
        </fieldset>
      </Form>
    </Panel>
  );
}

function StudentExams() {
  const exams = useApi<Exam[]>('/exams');
  const [working, setWorking] = useState<{ examId: string; token: string; paper: Paper }>();
  if (working) {
    return <Sitting examId={working.examId} token={working.token} paper={working.paper} onDone={() => { setWorking(undefined); exams.reload(); }} />;
  }
  return (
    <>
      <PageTitle title="Ujian Sekolah" description="Masukkan token dari pengawas pada waktu ujian. Jawaban disimpan otomatis; setiap ujian hanya dapat dikumpulkan sekali." />
      <Status loading={exams.loading} error={exams.error} empty={exams.data?.length === 0 ? 'Belum ada ujian untuk kelas Anda.' : undefined} />
      <ul className="grid gap-3">
        {exams.data?.map((exam) => (
          <li key={exam.id} className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-auto font-bold break-words">{exam.title}</h2>
              <Badge variant="secondary">{exam.subject.name}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">{schedule(exam)}</p>
            {exam.result ? (
              <p className="mt-2 text-sm font-semibold text-green-700">
                {exam.result.score === null ? 'Sudah dikumpulkan. Menunggu penilaian esai.' : `Nilai ${exam.result.score}`}
              </p>
            ) : (
              <div className="mt-3">
                <Form
                  submit="Kerjakan"
                  onSubmit={async ({ token }) => {
                    const { data } = await api<Paper>(`/exams/${exam.id}/open`, { method: 'POST', body: { token } });
                    setWorking({ examId: exam.id, token, paper: data });
                  }}
                >
                  <Field label="Token ujian" name="token" required maxLength={12} autoComplete="off" />
                </Form>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
