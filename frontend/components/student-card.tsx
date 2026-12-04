import { type Student, statusLabel } from '@/lib/types';

export function StudentSummary({ student }: { student: Student }) {
  return (
    <div className="flex gap-4">
      <span aria-hidden className="grid h-24 w-20 shrink-0 place-items-center rounded-xl bg-primary text-2xl font-bold text-white">
        {student.fullName.split(' ').slice(-2).map((word) => word[0]).join('').toUpperCase()}
      </span>
      <div className="min-w-0">
        <p className="font-bold">{student.fullName}</p>
        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">NIS</dt>
          <dd>{student.studentNumber}</dd>
          <dt className="text-muted-foreground">Kelas</dt>
          <dd>{student.currentClass?.name ?? '-'}</dd>
          <dt className="text-muted-foreground">Status</dt>
          <dd>{statusLabel[student.status]}</dd>
        </dl>
      </div>
    </div>
  );
}
