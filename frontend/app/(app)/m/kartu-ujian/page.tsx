'use client';

import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { formatDate } from '@/components/bulletin';
import { Field, Form, PageTitle, Panel, Select, Status, TextArea } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';
import { clock, type Options } from '@/lib/school';

interface Cards {
  settings: { examCardTitle: string | null; examCardNote: string | null; examCardSigner: string | null };
  cards: {
    id: string;
    fullName: string;
    studentNumber: string;
    className: string;
    exams: { title: string; subject: string; date: string; startTime: string; endTime: string }[];
  }[];
}

export default function ExamCards() {
  const { me, school } = useSession();
  const role = me.membership?.role;
  const admin = role === 'SCHOOL_ADMIN';
  const allowed = admin || role === 'STUDENT' || role === 'GUARDIAN';
  const options = useApi<Options>(admin ? '/options' : null);
  const [classChoice, setClass] = useState('');
  const classId = classChoice || options.data?.classes[0]?.id || '';
  const path = !allowed ? null : admin ? `/exam-cards${classId ? `?classId=${classId}` : ''}` : '/exam-cards';
  const { data, loading, error, reload } = useApi<Cards>(path);
  if (!allowed) return <Status error="Anda tidak memiliki akses ke halaman ini." />;

  return (
    <>
      <div className="grid gap-4 print:hidden">
        <PageTitle title="Kartu Ujian" description="Berisi jadwal ujian mendatang. Token ujian tidak dicetak." />
        {admin && data && (
          <Panel title="Pengaturan kartu">
            <Form
              key={JSON.stringify(data.settings)}
              submit="Simpan pengaturan"
              onSubmit={async (values) => {
                await api('/settings/exam-card', { method: 'PUT', body: values });
                reload();
              }}
            >
              <Field label="Judul kartu" name="examCardTitle" maxLength={120} defaultValue={data.settings.examCardTitle ?? ''} />
              <Field label="Nama penanda tangan" name="examCardSigner" maxLength={120} defaultValue={data.settings.examCardSigner ?? ''} />
              <TextArea label="Catatan pada kartu" name="examCardNote" maxLength={500} rows={3} defaultValue={data.settings.examCardNote ?? ''} />
            </Form>
          </Panel>
        )}
        {admin && (
          <div className="sm:max-w-xs">
            <Select label="Cetak untuk kelas" value={classId} onChange={(event) => setClass(event.target.value)}>
              {options.data?.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </Select>
          </div>
        )}
        {!!data?.cards.length && <Button type="button" className="w-fit" onClick={() => window.print()}>Cetak kartu</Button>}
      </div>
      <Status loading={loading} error={error || options.error} empty={data?.cards.length === 0 ? 'Tidak ada siswa untuk dicetak.' : undefined} />
      <div className="grid gap-4 md:grid-cols-2 print:grid-cols-2">
        {data?.cards.map((card) => (
          <article key={card.id} className="break-inside-avoid rounded-xl border-2 border-navy bg-white p-4 text-sm text-black">
            <p className="text-center font-bold">{data.settings.examCardTitle ?? 'Kartu Peserta Ujian'}</p>
            <p className="mb-3 text-center">{school?.name}</p>
            <p>Nama: <strong>{card.fullName}</strong></p>
            <p>NIS: {card.studentNumber}</p>
            <p>Kelas: {card.className}</p>
            {card.exams.length === 0 ? (
              <p className="mt-2">Belum ada jadwal ujian.</p>
            ) : (
              <ul className="mt-2 grid gap-1 border-t pt-2">
                {card.exams.map((exam) => (
                  <li key={`${exam.title}-${exam.date}-${exam.startTime}`}>{formatDate(exam.date, { day: 'numeric', month: 'short' })}, {clock(exam.startTime, exam.endTime)}: {exam.subject} ({exam.title})</li>
                ))}
              </ul>
            )}
            {data.settings.examCardNote && <p className="mt-2 text-xs whitespace-pre-line">{data.settings.examCardNote}</p>}
            {data.settings.examCardSigner && <p className="mt-8 text-right">{data.settings.examCardSigner}</p>}
          </article>
        ))}
      </div>
    </>
  );
}
