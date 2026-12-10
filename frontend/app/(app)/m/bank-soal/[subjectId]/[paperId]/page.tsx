'use client';

// One question paper, opened in the same form it was written in, with deleting it at the bottom.
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { QuestionPaperForm } from '@/components/question-paper-form';
import { ConfirmButton, Status } from '@/components/ui-kit';
import { api, useApi } from '@/lib/api';
import type { Paper } from '@/lib/question-bank';

export default function EditPaper() {
  const { subjectId, paperId } = useParams<{ subjectId: string; paperId: string }>();
  const router = useRouter();
  const paper = useApi<Paper>(`/question-sets/${paperId}`);
  const data = paper.data;
  const back = `/m/bank-soal/${subjectId}`;
  const used = data?.questions.some((question) => question.inExams > 0);

  return (
    <>
      <nav aria-label="Lokasi" className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        <Link href="/m/bank-soal" className="hover:text-primary hover:underline">Bank Soal</Link>
        <ChevronRight aria-hidden className="size-4" />
        <Link href={back} className="hover:text-primary hover:underline">{data?.subject.name ?? '...'}</Link>
        <ChevronRight aria-hidden className="size-4" />
        <span className="break-words text-foreground">{data?.title ?? '...'}</span>
      </nav>
      <Status loading={paper.loading} error={paper.error} />
      {data && (
        <>
          {/* Keyed by the saved version, so the form starts again from what the server holds. */}
          <QuestionPaperForm key={data.updatedAt} subject={data.subject} initial={data} onSaved={() => router.push(back)} onCancel={() => router.push(back)} />
          <section className="mx-auto grid w-full max-w-3xl gap-2 rounded-xl border border-destructive/30 bg-card p-4 text-sm">
            <h2 className="font-semibold">Hapus paket soal</h2>
            {used ? (
              <p className="text-muted-foreground">Paket ini tidak dapat dihapus karena ada soalnya yang sudah dipakai ujian.</p>
            ) : (
              <>
                <p className="text-muted-foreground">Paket dan semua soalnya dihapus permanen.</p>
                <ConfirmButton
                  label="Hapus paket soal"
                  yes="Ya, hapus paket ini"
                  onConfirm={async () => {
                    await api(`/question-sets/${paperId}`, { method: 'DELETE' });
                    router.push(back);
                  }}
                />
              </>
            )}
          </section>
        </>
      )}
    </>
  );
}
