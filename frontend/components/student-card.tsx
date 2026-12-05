import { fileUrl } from '@/lib/api';
import { type Student, statusLabel } from '@/lib/types';

export function StudentPhoto({ student }: { student: Pick<Student, 'fullName' | 'photoFileId'> }) {
  if (student.photoFileId) {
    // eslint-disable-next-line @next/next/no-img-element -- served by the API with the session cookie
    return <img src={fileUrl(student.photoFileId)} alt={`Foto ${student.fullName}`} className="h-24 w-20 shrink-0 rounded-xl object-cover" />;
  }
  return (
    <span aria-hidden className="grid h-24 w-20 shrink-0 place-items-center rounded-xl bg-primary text-2xl font-bold text-white">
      {student.fullName.split(' ').slice(-2).map((word) => word[0]).join('').toUpperCase()}
    </span>
  );
}

export function StudentSummary({ student }: { student: Student }) {
  return (
    <div className="flex gap-4">
      <StudentPhoto student={student} />
      <div className="min-w-0">
        <p className="font-bold">{student.fullName}</p>
        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">NIS</dt>
          <dd>{student.studentNumber}</dd>
          <dt className="text-muted-foreground">Kelas</dt>
          <dd>{student.currentClass?.name ?? '-'}</dd>
          {student.currentClass?.major && (
            <>
              <dt className="text-muted-foreground">Jurusan</dt>
              <dd>{student.currentClass.major.name}</dd>
            </>
          )}
          <dt className="text-muted-foreground">Status</dt>
          <dd>{statusLabel[student.status]}</dd>
        </dl>
      </div>
    </div>
  );
}
