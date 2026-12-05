'use client';

// A student's exam screen. Every answer is kept on this device at once and sent to the server regularly,
// so a dropped connection or a closed tab does not lose the work.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from '@/components/app-shell';
import { PageTitle, Panel } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '@/lib/api';

export interface Paper {
  title: string;
  endTime: string;
  draft: Record<string, string>;
  questions: { id: string; kind: 'CHOICE' | 'ESSAY'; prompt: string; options: Record<string, string> | null }[];
}
export interface Result {
  score: number | null;
  correct: number;
  total: number;
  essaysWaiting: number;
}

const SAVE_EVERY_MS = 15_000;

interface Backup {
  answers: Record<string, string>;
  /** True while the device holds answers the server has not confirmed. */
  unsent: boolean;
}

function readBackup(key: string): Backup | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function Sitting({ examId, token, paper, onDone }: { examId: string; token: string; paper: Paper; onDone: () => void }) {
  const key = `exam:${useSession().me.userId}:${examId}`;
  // Unsent answers on this device are newer than the server's copy; otherwise the server's copy wins,
  // which matters when the student has moved to another computer.
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    const local = readBackup(key);
    return local?.unsent ? { ...paper.draft, ...local.answers } : paper.draft;
  });
  const [saved, setSaved] = useState('Jawaban disimpan otomatis.');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>();
  const latest = useRef(answers);
  const dirty = useRef(true);
  const leaves = useRef(0);
  const finished = useRef(false);

  const keep = useCallback(
    (unsent: boolean) => {
      try {
        localStorage.setItem(key, JSON.stringify({ answers: latest.current, unsent } satisfies Backup));
      } catch {
        // Storage may be disabled; the server copy still works.
      }
    },
    [key],
  );

  const save = useCallback(async () => {
    if (finished.current || (!dirty.current && !leaves.current)) return;
    const sending = latest.current;
    const counted = leaves.current;
    try {
      await api(`/exams/${examId}/save`, { method: 'POST', body: { token, answers: sending, leaves: counted } });
      leaves.current -= counted;
      if (latest.current === sending) {
        dirty.current = false;
        keep(false);
      }
      setSaved(`Tersimpan di server pukul ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}.`);
    } catch (failure) {
      setSaved(
        failure instanceof ApiError && failure.status < 500
          ? `Belum tersimpan di server: ${failure.message}`
          : 'Koneksi terputus. Jawaban tersimpan di perangkat ini dan akan dikirim lagi.',
      );
    }
  }, [examId, token, keep]);

  useEffect(() => {
    const timer = setInterval(save, SAVE_EVERY_MS);
    const visibility = () => {
      if (!document.hidden) return;
      leaves.current += 1;
      void save();
    };
    const warn = (event: BeforeUnloadEvent) => {
      if (!finished.current) event.preventDefault();
    };
    window.addEventListener('online', save);
    window.addEventListener('beforeunload', warn);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', save);
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [save]);

  function change(questionId: string, value: string) {
    const next = { ...latest.current, [questionId]: value };
    latest.current = next;
    dirty.current = true;
    keep(true);
    setAnswers(next);
  }

  const answered = paper.questions.filter((question) => answers[question.id]?.trim()).length;

  async function submit() {
    if (answered < paper.questions.length && !window.confirm('Masih ada soal yang kosong. Kumpulkan sekarang?')) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api<Result>(`/exams/${examId}/submit`, { method: 'POST', body: { token, answers: latest.current } });
      finished.current = true;
      localStorage.removeItem(key);
      setResult(data);
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : 'Tidak ada koneksi. Jawaban masih tersimpan di perangkat ini; tekan Kumpulkan lagi setelah tersambung.',
      );
    }
    setBusy(false);
  }

  if (result) {
    return (
      <Panel title={paper.title}>
        <p className="text-lg font-bold">
          {result.score === null
            ? `Jawaban terkirim. ${result.essaysWaiting} esai menunggu dinilai guru.`
            : `Jawaban terkirim. Nilai Anda: ${result.score}`}
        </p>
        <Button type="button" className="mt-3" onClick={onDone}>Kembali ke daftar ujian</Button>
      </Panel>
    );
  }

  return (
    <>
      <PageTitle
        title={paper.title}
        description={`Kumpulkan sebelum pukul ${paper.endTime.replace(':', '.')}. Berpindah tab atau aplikasi dicatat dan terlihat oleh pengawas.`}
      />
      <p role="status" className="text-sm font-medium text-muted-foreground">{saved}</p>
      <ol className="grid gap-4">
        {paper.questions.map((question, index) => (
          <li key={question.id} className="rounded-xl border bg-card p-4">
            <fieldset className="grid gap-2">
              <legend className="mb-2 font-semibold break-words whitespace-pre-line">{index + 1}. {question.prompt}</legend>
              {question.options ? (
                Object.entries(question.options).map(([option, label]) => (
                  <label key={option} className="flex items-start gap-2 text-sm">
                    <input type="radio" name={question.id} className="mt-1" checked={answers[question.id] === option} onChange={() => change(question.id, option)} />
                    <span>{option}. {label}</span>
                  </label>
                ))
              ) : (
                <textarea
                  aria-label={`Jawaban soal ${index + 1}`}
                  rows={5}
                  maxLength={5000}
                  className="rounded-lg border border-input bg-card px-2.5 py-1.5 text-sm"
                  value={answers[question.id] ?? ''}
                  onChange={(event) => change(question.id, event.target.value)}
                />
              )}
            </fieldset>
          </li>
        ))}
      </ol>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="button" className="w-fit" disabled={busy} onClick={submit}>
        {busy ? 'Mengirim...' : `Kumpulkan (${answered} dari ${paper.questions.length} terjawab)`}
      </Button>
    </>
  );
}
