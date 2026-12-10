'use client';

// A question paper written like a form: a heading card with the title, exam kind and grade, then one card per question that is
// added, moved, copied or removed one at a time. The whole paper is saved at once.
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, ApiError } from '@/lib/api';
import { type ExamKind, examKinds } from '@/lib/grades';
import {
  blankQuestion, copyOf, type DraftQuestion, draftOf, GRADES, MAX_PAPER_QUESTIONS, OPTION_KEYS, type OptionKey, type Paper, payloadOf, problemsOf,
  type QuestionKind,
} from '@/lib/question-bank';

interface Props {
  subject: { id: string; name: string };
  /** The saved paper when editing; none for a new one. */
  initial?: Paper;
  onSaved: (paperId: string) => void;
  onCancel: () => void;
}

const kindText: Record<QuestionKind, string> = { CHOICE: 'Pilihan ganda', ESSAY: 'Esai' };

export function QuestionPaperForm({ subject, initial, onSaved, onCancel }: Props) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [gradeLevel, setGradeLevel] = useState(initial?.gradeLevel ?? 0);
  // Chosen by the author on purpose: no kind is preselected.
  const [kind, setKind] = useState<ExamKind | ''>(initial?.kind ?? '');
  const [questions, setQuestions] = useState<DraftQuestion[]>(() => (initial?.questions.length ? initial.questions.map(draftOf) : [blankQuestion()]));
  const [active, setActive] = useState(questions[0]?.key ?? '');
  const [focus, setFocus] = useState<string>();
  const [checked, setChecked] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string[]>([]);
  const titleId = useId();
  const gradeId = useId();
  const kindId = useId();
  const descriptionId = useId();
  const grades = initial && !GRADES.includes(initial.gradeLevel) ? [initial.gradeLevel, ...GRADES] : GRADES;

  // Leaving the page with unsaved questions asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // A new or moved card is brought into view, and a new one gets the cursor.
  useEffect(() => {
    if (!focus) return;
    const prompt = document.getElementById(`prompt-${focus}`);
    prompt?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    prompt?.focus({ preventScroll: true });
    setFocus(undefined);
  }, [focus]);

  /** Any change marks the paper unsaved and clears the last save's message, which may no longer be true. */
  function edited() {
    setDirty(true);
    setFailure([]);
  }

  function change(next: DraftQuestion[]) {
    setQuestions(next);
    edited();
  }
  const update = (key: string, patch: Partial<DraftQuestion>) => change(questions.map((question) => (question.key === key ? { ...question, ...patch } : question)));

  function add(after?: string) {
    if (questions.length >= MAX_PAPER_QUESTIONS) return;
    const at = after ? questions.findIndex((question) => question.key === after) + 1 : questions.length;
    const kind = questions[at - 1]?.kind ?? 'CHOICE';
    const fresh = blankQuestion(kind);
    change([...questions.slice(0, at), fresh, ...questions.slice(at)]);
    setActive(fresh.key);
    setFocus(fresh.key);
  }

  function duplicate(key: string) {
    if (questions.length >= MAX_PAPER_QUESTIONS) return;
    const at = questions.findIndex((question) => question.key === key);
    const copy = copyOf(questions[at]);
    change([...questions.slice(0, at + 1), copy, ...questions.slice(at + 1)]);
    setActive(copy.key);
    setFocus(copy.key);
  }

  function move(key: string, step: -1 | 1) {
    const at = questions.findIndex((question) => question.key === key);
    const to = at + step;
    if (to < 0 || to >= questions.length) return;
    const next = [...questions];
    [next[at], next[to]] = [next[to], next[at]];
    change(next);
    setFocus(key);
  }

  function remove(key: string) {
    const next = questions.filter((question) => question.key !== key);
    change(next.length ? next : [blankQuestion()]);
  }

  async function save() {
    setChecked(true);
    setFailure([]);
    const heading = [!title.trim() && 'Tulis judul paket soal.', !kind && 'Pilih jenis ujian.', !gradeLevel && 'Pilih tingkat kelas.'].filter(Boolean) as string[];
    const firstWrong = questions.find((question) => problemsOf(question).length);
    if (heading.length || firstWrong) {
      setFailure([...heading, ...(firstWrong ? [`Soal nomor ${questions.indexOf(firstWrong) + 1} belum lengkap.`] : [])]);
      if (firstWrong && !heading.length) setFocus(firstWrong.key);
      return;
    }
    setBusy(true);
    const body = { gradeLevel, kind, title: title.trim(), ...(description.trim() ? { description: description.trim() } : {}), questions: questions.map(payloadOf) };
    try {
      const { data } = initial
        ? await api<{ id: string }>(`/question-sets/${initial.id}`, { method: 'PUT', body })
        : await api<{ id: string }>('/question-sets', { method: 'POST', body: { subjectId: subject.id, ...body } });
      setDirty(false);
      onSaved(data.id);
    } catch (error) {
      setFailure(error instanceof ApiError && error.details.length ? error.details : [(error as Error).message]);
      setBusy(false);
    }
  }

  function cancel() {
    if (dirty && !window.confirm('Perubahan pada paket soal ini belum disimpan. Tinggalkan halaman?')) return;
    onCancel();
  }

  const essays = questions.filter((question) => question.kind === 'ESSAY').length;

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-4 pb-4">
      <section className="grid gap-3 rounded-xl border border-t-8 border-t-primary bg-card p-5 shadow-sm">
        <p className="text-xs font-semibold tracking-wide text-primary uppercase">{subject.name}</p>
        <div className="grid gap-1.5">
          <Label htmlFor={titleId}>Judul paket soal</Label>
          <Input
            id={titleId}
            value={title}
            maxLength={150}
            placeholder="Misalnya: UTS Ganjil Kelas X"
            className="h-11 text-lg font-semibold"
            aria-invalid={checked && !title.trim()}
            onChange={(event) => { setTitle(event.target.value); edited(); }}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
          <div className="grid content-start gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor={kindId}>Jenis ujian</Label>
              <select
                id={kindId}
                value={kind}
                aria-invalid={checked && !kind}
                className="h-8 rounded-lg border border-input bg-card px-2 text-sm aria-invalid:border-destructive"
                onChange={(event) => { setKind(event.target.value as ExamKind); edited(); }}
              >
                <option value="" disabled>Pilih jenis</option>
                {Object.entries(examKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={gradeId}>Tingkat kelas</Label>
              <select
                id={gradeId}
                value={gradeLevel || ''}
                aria-invalid={checked && !gradeLevel}
                className="h-8 rounded-lg border border-input bg-card px-2 text-sm aria-invalid:border-destructive"
                onChange={(event) => { setGradeLevel(Number(event.target.value)); edited(); }}
              >
                <option value="" disabled>Pilih tingkat</option>
                {grades.map((grade) => <option key={grade} value={grade}>Kelas {grade}</option>)}
              </select>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={descriptionId}>Petunjuk (opsional)</Label>
            <textarea
              id={descriptionId}
              rows={4}
              maxLength={1000}
              value={description}
              placeholder="Misalnya: Kerjakan dengan jujur. Waktu 90 menit."
              className="rounded-lg border border-input bg-card px-2.5 py-1.5 text-sm"
              onChange={(event) => { setDescription(event.target.value); edited(); }}
            />
          </div>
        </div>
      </section>

      {questions.map((question, index) => (
        <QuestionCard
          key={question.key}
          question={question}
          number={index + 1}
          total={questions.length}
          active={active === question.key}
          problems={checked ? problemsOf(question) : []}
          full={questions.length >= MAX_PAPER_QUESTIONS}
          onActivate={() => setActive(question.key)}
          onChange={(patch) => update(question.key, patch)}
          onMove={(step) => move(question.key, step)}
          onCopy={() => duplicate(question.key)}
          onRemove={() => remove(question.key)}
          onAddBelow={() => add(question.key)}
        />
      ))}

      <Button type="button" variant="outline" className="h-11 border-dashed" disabled={questions.length >= MAX_PAPER_QUESTIONS} onClick={() => add()}>
        <Plus aria-hidden /> Tambah soal
      </Button>
      {questions.length >= MAX_PAPER_QUESTIONS && <p className="text-center text-sm text-muted-foreground">Satu paket paling banyak {MAX_PAPER_QUESTIONS} soal.</p>}

      <div className="sticky bottom-0 z-10 -mx-1 grid gap-2 rounded-t-xl border bg-background/95 px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] backdrop-blur">
        {failure.length > 0 && (
          <ul role="alert" className="max-h-32 overflow-y-auto text-sm text-destructive">
            {failure.map((line, index) => <li key={index}>{line}</li>)}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-auto text-sm text-muted-foreground">
            {questions.length} soal{essays ? ` · ${essays} esai` : ''}{dirty ? ' · belum disimpan' : ''}
          </p>
          <Button type="button" variant="ghost" disabled={busy} onClick={cancel}>Batal</Button>
          <Button type="button" disabled={busy} onClick={save}>{busy ? 'Menyimpan...' : 'Simpan paket soal'}</Button>
        </div>
      </div>
    </div>
  );
}

interface CardProps {
  question: DraftQuestion;
  number: number;
  total: number;
  active: boolean;
  problems: string[];
  full: boolean;
  onActivate: () => void;
  onChange: (patch: Partial<DraftQuestion>) => void;
  onMove: (step: -1 | 1) => void;
  onCopy: () => void;
  onRemove: () => void;
  onAddBelow: () => void;
}

function QuestionCard({ question, number, total, active, problems, full, onActivate, onChange, onMove, onCopy, onRemove, onAddBelow }: CardProps) {
  const kindId = useId();
  const used = question.inExams > 0;
  const setOption = (key: OptionKey, value: string) => onChange({ options: { ...question.options, [key]: value } });

  return (
    <section
      aria-label={`Soal ${number}`}
      onFocusCapture={onActivate}
      onClick={onActivate}
      className={`grid gap-3 rounded-xl border bg-card p-4 shadow-sm transition-colors sm:p-5 ${active ? 'border-l-4 border-l-primary' : ''} ${problems.length ? 'border-destructive/60' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">Soal {number}</h2>
        {used && <Badge variant="secondary">Dipakai di {question.inExams} ujian</Badge>}
        <div className="ml-auto flex items-center gap-2">
          <Label htmlFor={kindId} className="sr-only">Jenis soal {number}</Label>
          <select
            id={kindId}
            value={question.kind}
            disabled={used}
            title={used ? 'Soal yang sudah dipakai ujian tidak dapat diubah jenisnya.' : undefined}
            className="h-8 rounded-lg border border-input bg-card px-2 text-sm"
            onChange={(event) => onChange({ kind: event.target.value as QuestionKind })}
          >
            {(Object.keys(kindText) as QuestionKind[]).map((kind) => <option key={kind} value={kind}>{kindText[kind]}</option>)}
          </select>
        </div>
      </div>

      <textarea
        id={`prompt-${question.key}`}
        aria-label={`Pertanyaan soal ${number}`}
        rows={3}
        maxLength={2000}
        value={question.prompt}
        placeholder="Tulis pertanyaan"
        className="rounded-lg border border-input bg-muted/40 px-3 py-2 text-sm focus:bg-card"
        onChange={(event) => onChange({ prompt: event.target.value })}
      />

      {question.kind === 'CHOICE' ? (
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-xs text-muted-foreground">Isi keempat pilihan, lalu klik bulatan di samping jawaban yang benar.</legend>
          {OPTION_KEYS.map((key) => (
            <div key={key} className={`flex items-center gap-2 rounded-lg px-1 ${question.answer === key ? 'bg-green-50 ring-1 ring-green-600/40' : ''}`}>
              <input
                type="radio"
                name={`answer-${question.key}`}
                className="size-4 accent-green-700"
                checked={question.answer === key}
                aria-label={`Jawaban benar soal ${number}: pilihan ${key}`}
                onChange={() => onChange({ answer: key })}
              />
              <span className="w-5 text-sm font-semibold">{key}.</span>
              <Input
                aria-label={`Soal ${number}, pilihan ${key}`}
                value={question.options[key]}
                maxLength={300}
                placeholder={`Pilihan ${key}`}
                className="border-0 border-b bg-transparent shadow-none focus-visible:ring-0"
                onChange={(event) => setOption(key, event.target.value)}
              />
              {question.answer === key && <span className="shrink-0 text-xs font-semibold text-green-700">Benar</span>}
            </div>
          ))}
        </fieldset>
      ) : (
        <p className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
          Siswa menjawab dengan teks. Nilainya diisi guru setelah ujian, di halaman Ujian.
        </p>
      )}

      {problems.length > 0 && (
        <ul role="alert" className="text-sm text-destructive">
          {problems.map((problem) => <li key={problem}>{problem}</li>)}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-end gap-1 border-t pt-3">
        <Button type="button" size="sm" variant="ghost" disabled={number === 1} onClick={() => onMove(-1)} aria-label={`Naikkan soal ${number}`}><ArrowUp aria-hidden /></Button>
        <Button type="button" size="sm" variant="ghost" disabled={number === total} onClick={() => onMove(1)} aria-label={`Turunkan soal ${number}`}><ArrowDown aria-hidden /></Button>
        <Button type="button" size="sm" variant="ghost" disabled={full} onClick={onCopy}><Copy aria-hidden /> Duplikat</Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={used}
          title={used ? 'Soal yang sudah dipakai ujian tidak dapat dihapus.' : undefined}
          className="text-destructive hover:text-destructive"
          onClick={onRemove}
        >
          <Trash2 aria-hidden /> Hapus
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={full} onClick={onAddBelow}><Plus aria-hidden /> Soal di bawah ini</Button>
      </div>
    </section>
  );
}
