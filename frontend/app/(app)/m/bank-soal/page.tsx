'use client';

// The question bank's first level: one tile per subject the member works with. Teachers see the subjects on their
// timetable; administrators see every subject of the school.
import { BookOpen, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useSession } from '@/components/app-shell';
import { PageTitle, Status } from '@/components/ui-kit';
import { useApi } from '@/lib/api';
import type { BankSubject } from '@/lib/question-bank';

export default function QuestionBank() {
  const role = useSession().me.membership?.role;
  const admin = role === 'SCHOOL_ADMIN';
  const subjects = useApi<BankSubject[]>(admin || role === 'TEACHER' ? '/question-sets/subjects' : null);
  if (!admin && role !== 'TEACHER') return <Status error="Bank soal hanya untuk guru dan admin sekolah." />;

  return (
    <>
      <PageTitle
        title="Bank Soal"
        description={
          admin
            ? 'Semua mata pelajaran sekolah. Pilih mata pelajaran untuk melihat dan membuat paket soal ujian.'
            : 'Mata pelajaran yang Anda ajar menurut jadwal. Pilih mata pelajaran untuk melihat dan membuat paket soal ujian.'
        }
      />
      <Status
        loading={subjects.loading}
        error={subjects.error}
        empty={
          subjects.data?.length === 0
            ? admin
              ? 'Belum ada mata pelajaran. Tambahkan dulu di menu Mata Pelajaran.'
              : 'Belum ada mata pelajaran di jadwal mengajar Anda. Minta admin sekolah menambahkan jadwal Anda.'
            : undefined
        }
      />
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {subjects.data?.map((subject) => (
          <li key={subject.id}>
            <Link
              href={`/m/bank-soal/${subject.id}`}
              className="group flex h-full items-center gap-3 rounded-xl border bg-card p-4 shadow-sm transition hover:border-primary hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <BookOpen aria-hidden className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold break-words">{subject.name}</span>
                <span className="block text-sm text-muted-foreground">
                  {subject.code} · {subject.papers} paket · {subject.questions} soal
                </span>
              </span>
              <ChevronRight aria-hidden className="size-5 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
