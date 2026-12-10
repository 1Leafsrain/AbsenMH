'use client';

// The question papers of one subject, with the button that opens the form for a new one.
import { ChevronRight, FileText, Plus } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useSession } from '@/components/app-shell';
import { postedOn } from '@/components/bulletin';
import { PageTitle, Status } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { useApi } from '@/lib/api';
import { examKinds } from '@/lib/grades';
import type { PaperList } from '@/lib/question-bank';

export default function SubjectPapers() {
  const { subjectId } = useParams<{ subjectId: string }>();
  const admin = useSession().me.membership?.role === 'SCHOOL_ADMIN';
  const list = useApi<PaperList>(`/question-sets?subjectId=${subjectId}`);
  const subject = list.data?.subject;

  return (
    <>
      <nav aria-label="Lokasi" className="flex items-center gap-1 text-sm text-muted-foreground">
        <Link href="/m/bank-soal" className="hover:text-primary hover:underline">Bank Soal</Link>
        <ChevronRight aria-hidden className="size-4" />
        <span className="text-foreground">{subject?.name ?? '...'}</span>
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageTitle
          title={subject ? `Soal Ujian ${subject.name}` : 'Soal Ujian'}
          description={admin ? 'Semua paket soal mata pelajaran ini, dari semua guru.' : 'Paket soal yang Anda buat untuk mata pelajaran ini.'}
        />
        {subject && (
          <Link href={`/m/bank-soal/${subjectId}/baru`} className={buttonVariants()}>
            <Plus aria-hidden /> Tambah Soal Ujian
          </Link>
        )}
      </div>
      <Status
        loading={list.loading}
        error={list.error}
        empty={list.data?.papers.length === 0 ? 'Belum ada paket soal. Klik "Tambah Soal Ujian" untuk membuat yang pertama.' : undefined}
      />
      <ul className="grid gap-3">
        {list.data?.papers.map((paper) => (
          <li key={paper.id}>
            <Link
              href={`/m/bank-soal/${subjectId}/${paper.id}`}
              className="group flex items-start gap-3 rounded-xl border bg-card p-4 shadow-sm transition hover:border-primary hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <FileText aria-hidden className="size-5" />
              </span>
              <span className="grid min-w-0 flex-1 gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold break-words">{paper.title}</span>
                  <Badge>{examKinds[paper.kind]}</Badge>
                  <Badge variant="secondary">Kelas {paper.gradeLevel}</Badge>
                  {paper.inExams && <Badge>Dipakai ujian</Badge>}
                </span>
                <span className="text-sm text-muted-foreground">
                  {paper.questions} soal{paper.essays ? ` (${paper.essays} esai)` : ''} · diubah {postedOn(paper.updatedAt)}
                  {admin && paper.author ? ` · ${paper.author}` : ''}
                </span>
                {paper.description && <span className="line-clamp-2 text-sm">{paper.description}</span>}
              </span>
              <ChevronRight aria-hidden className="mt-2 size-5 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
