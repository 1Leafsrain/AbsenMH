// The question bank: subjects, question papers ("paket soal") and the questions of a paper as the form edits them.
import type { ExamKind } from '@/lib/grades';

export type QuestionKind = 'CHOICE' | 'ESSAY';
export const OPTION_KEYS = ['A', 'B', 'C', 'D'] as const;
export type OptionKey = (typeof OPTION_KEYS)[number];

/** The most questions one paper holds; the server checks the same number. */
export const MAX_PAPER_QUESTIONS = 100;
/** SMP and SMA: grades 7 to 12. */
export const GRADES = [7, 8, 9, 10, 11, 12];

export interface BankSubject {
  id: string;
  code: string;
  name: string;
  papers: number;
  questions: number;
}

export interface PaperSummary {
  id: string;
  title: string;
  kind: ExamKind;
  description: string | null;
  gradeLevel: number;
  updatedAt: string;
  author: string | null;
  questions: number;
  essays: number;
  inExams: boolean;
}

export interface PaperList {
  subject: { id: string; code: string; name: string };
  papers: PaperSummary[];
}

export interface StoredQuestion {
  id: string;
  kind: QuestionKind;
  prompt: string;
  optionA: string | null;
  optionB: string | null;
  optionC: string | null;
  optionD: string | null;
  answer: OptionKey | null;
  /** How many exams use the question. */
  inExams: number;
}

export interface Paper {
  id: string;
  title: string;
  kind: ExamKind;
  description: string | null;
  gradeLevel: number;
  updatedAt: string;
  subject: { id: string; code: string; name: string };
  questions: StoredQuestion[];
}

/** One question card of the form. `key` keeps React's identity while cards move; `id` is set once saved. */
export interface DraftQuestion {
  key: string;
  id?: string;
  kind: QuestionKind;
  prompt: string;
  options: Record<OptionKey, string>;
  answer: OptionKey | '';
  inExams: number;
}

let counter = 0;
const nextKey = () => `q${Date.now().toString(36)}${(counter += 1)}`;

export const blankQuestion = (kind: QuestionKind = 'CHOICE'): DraftQuestion => ({
  key: nextKey(),
  kind,
  prompt: '',
  options: { A: '', B: '', C: '', D: '' },
  answer: '',
  inExams: 0,
});

/** A copy without its id, so saving makes a new question. */
export const copyOf = (question: DraftQuestion): DraftQuestion => ({ ...question, key: nextKey(), id: undefined, options: { ...question.options }, inExams: 0 });

export const draftOf = (question: StoredQuestion): DraftQuestion => ({
  key: nextKey(),
  id: question.id,
  kind: question.kind,
  prompt: question.prompt,
  options: { A: question.optionA ?? '', B: question.optionB ?? '', C: question.optionC ?? '', D: question.optionD ?? '' },
  answer: question.answer ?? '',
  inExams: question.inExams,
});

/** What is missing in a card, in the order a teacher would fix it; empty when it can be saved. */
export function problemsOf(question: DraftQuestion): string[] {
  const problems: string[] = [];
  if (!question.prompt.trim()) problems.push('Tulis pertanyaannya.');
  if (question.kind === 'CHOICE') {
    const empty = OPTION_KEYS.filter((key) => !question.options[key].trim());
    if (empty.length) problems.push(`Isi pilihan ${empty.join(', ')}.`);
    if (!question.answer) problems.push('Pilih jawaban yang benar.');
  }
  return problems;
}

/** The body the server takes for one question. */
export function payloadOf(question: DraftQuestion) {
  const id = question.id ? { id: question.id } : {};
  if (question.kind === 'ESSAY') return { ...id, kind: 'ESSAY' as const, prompt: question.prompt.trim() };
  return {
    ...id,
    kind: 'CHOICE' as const,
    prompt: question.prompt.trim(),
    optionA: question.options.A.trim(),
    optionB: question.options.B.trim(),
    optionC: question.options.C.trim(),
    optionD: question.options.D.trim(),
    answer: question.answer,
  };
}
