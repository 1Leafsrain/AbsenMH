'use client';

// A new question paper for one subject.
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { QuestionPaperForm } from '@/components/question-paper-form';
import { Status } from '@/components/ui-kit';
import { useApi } from '@/lib/api';
import type { PaperList } from '@/lib/question-bank';

export default function NewPaper() {
  const { subjectId } = useParams<{ subjectId: string }>();
  const router = useRouter();
  // The list answers 403 or 404 for a subject the member cannot write for, before anything is typed.
  const list = useApi<PaperList>(`/question-sets?subjectId=${subjectId}`);
  const subject = list.data?.subject;
  const back = `/m/bank-soal/${subjectId}`;

  return (
    <>
      <nav aria-label="Lokasi" className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        <Link href="/m/bank-soal" className="hover:text-primary hover:underline">Bank Soal</Link>
        <ChevronRight aria-hidden className="size-4" />
        <Link href={back} className="hover:text-primary hover:underline">{subject?.name ?? '...'}</Link>
        <ChevronRight aria-hidden className="size-4" />
        <span className="text-foreground">Soal ujian baru</span>
      </nav>
      <Status loading={list.loading} error={list.error} />
      {subject && <QuestionPaperForm subject={subject} onSaved={() => router.push(back)} onCancel={() => router.push(back)} />}
    </>
  );
}
