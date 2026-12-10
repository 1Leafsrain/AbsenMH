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
import { type ExamKind, examKinds } from '@/lib/grades';
import type { Paper as QuestionPaper, PaperList } from '@/lib/question-bank';
import { clock, type Options } from '@/lib/school';

interface Exam {
  id: string;
  title: string;
  kind: ExamKind;
  semester: number;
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

function KindBadges({ exam }: { exam: Exam }) {
  return (
    <>
      <Badge>{examKinds[exam.kind]}</Badge>
      <Badge variant="outline">Semester {exam.semester}</Badge>
    </>
  );
}

const views = { monitor: 'Pantau', results: 'Hasil', essays: 'Nilai esai' };
type View = keyof typeof views;

function StaffExams() {
  const exams = useApi<Exam[]>('/exams');
  const [shown, setShown] = useState<{ id: string; view: View }>();
  const [kind, setKind] = useState('');
  const [semester, setSemester] = useState('');
  const listed = exams.data?.filter((exam) => (!kind || exam.kind === kind) && (!semester || exam.semester === Number(semester)));
  return (
    <>
      <PageTitle title="Ujian" description="Jadwal, token, dan hasil. Bagikan token hanya di ruang ujian." />
      <NewExam onCreated={exams.reload} />
      {!!exams.data?.length && (
        <div className="mb-3 flex flex-wrap gap-3">
          <div className="w-44">
            <Select label="Jenis ujian" value={kind} onChange={(event) => setKind(event.target.value)}>
              <option value="">Semua jenis</option>
              {Object.entries(examKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </Select>
          </div>
          <div className="w-36">
            <Select label="Semester" value={semester} onChange={(event) => setSemester(event.target.value)}>
              <option value="">Semua semester</option>
              <option value="1">Semester 1</option>
              <option value="2">Semester 2</option>
            </Select>
          </div>
        </div>
      )}
      <Status
        loading={exams.loading}
        error={exams.error}
        empty={exams.data?.length === 0 ? 'Belum ada ujian.' : listed?.length === 0 ? 'Tidak ada ujian dengan jenis dan semester ini.' : undefined}
      />
      <ul className="grid gap-3">
        {listed?.map((exam) => (
          <li key={exam.id} className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-auto font-bold break-words">{exam.title}</h2>
              <KindBadges exam={exam} />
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
            {shown?.id === exam.id && shown.view === 'results' && <Results examId={exam.id} kind={exam.kind} semester={exam.semester} />}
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
  const [paperId, setPaperId] = useState('');
  const subject = subjectId || options.data?.subjects[0]?.id || '';
  // Questions come from the subject's question papers in the question bank; one exam may take from several papers.
  const papers = useApi<PaperList>(subject ? `/question-sets?subjectId=${subject}` : null);
  const paper = papers.data?.papers.some((row) => row.id === paperId) ? paperId : (papers.data?.papers[0]?.id ?? '');
  const questions = useApi<QuestionPaper>(paper ? `/question-sets/${paper}` : null);
  const inPaper = questions.data?.questions.map((question) => question.id) ?? [];
  const allChosen = inPaper.length > 0 && inPaper.every((id) => chosen.includes(id));

  return (
    <Panel title="Buat ujian">
      <Status error={options.error} />
      <Form
        submit="Simpan ujian"
        onSubmit={async (values) => {
          if (!chosen.length) throw new Error('Pilih minimal satu soal.');
          await api('/exams', { method: 'POST', body: { ...values, semester: Number(values.semester), subjectId: subject, questionIds: chosen } });
          setChosen([]);
          onCreated();
        }}
      >
        <Field label="Judul ujian" name="title" required maxLength={150} />
        {/* Kind and semester are always chosen by hand: school years start at different times from school to school. */}
        <Select label="Jenis ujian" name="kind" required defaultValue="">
          <option value="" disabled>Pilih jenis ujian</option>
          {Object.entries(examKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </Select>
        <Select label="Semester" name="semester" required defaultValue="">
          <option value="" disabled>Pilih semester</option>
          <option value="1">Semester 1 (ganjil)</option>
          <option value="2">Semester 2 (genap)</option>
        </Select>
        <Select label="Mata pelajaran" value={subject} onChange={(event) => { setSubjectId(event.target.value); setPaperId(''); setChosen([]); }}>
          {options.data?.subjects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select>
        <Select label="Kelas" name="classId" required>
          {options.data?.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select>
        <Field label="Tanggal" name="date" type="date" required />
        <Field label="Jam mulai" name="startTime" type="time" required />
        <Field label="Jam selesai" name="endTime" type="time" required />
        <fieldset className="grid gap-2 rounded-lg border p-3 sm:col-span-2">
          <legend className="px-1 text-sm font-medium">Soal dari bank soal ({chosen.length} dipilih)</legend>
          <Status
            loading={!!subject && papers.loading}
            error={papers.error}
            empty={papers.data?.papers.length === 0 ? 'Belum ada paket soal untuk mata pelajaran ini. Buat dulu di menu Bank Soal.' : undefined}
          />
          {!!papers.data?.papers.length && (
            <Select label="Paket soal" value={paper} onChange={(event) => setPaperId(event.target.value)}>
              {papers.data.papers.map((row) => <option key={row.id} value={row.id}>{row.title} · {examKinds[row.kind]} · Kelas {row.gradeLevel} · {row.questions} soal</option>)}
            </Select>
          )}
          <Status loading={!!paper && questions.loading} error={questions.error} />
          {inPaper.length > 0 && (
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={allChosen}
                onChange={(event) => setChosen(event.target.checked ? [...new Set([...chosen, ...inPaper])] : chosen.filter((id) => !inPaper.includes(id)))}
              />
              Pilih semua soal paket ini
            </label>
          )}
          <div className="grid max-h-64 gap-1 overflow-y-auto">
            {questions.data?.questions.map((question, index) => (
              <label key={question.id} className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={chosen.includes(question.id)}
                  onChange={(event) => setChosen(event.target.checked ? [...chosen, question.id] : chosen.filter((item) => item !== question.id))}
                />
                <span>{index + 1}. {question.kind === 'ESSAY' && '(Esai) '}{question.prompt}</span>
              </label>
            ))}
          </div>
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
              <KindBadges exam={exam} />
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
