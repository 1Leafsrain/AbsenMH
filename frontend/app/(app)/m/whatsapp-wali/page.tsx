'use client';

import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { GuardianContacts } from '@/components/guardian-contacts';
import { GuardianQueue } from '@/components/guardian-queue';
import { PageTitle, Panel, Select, Status, TextArea } from '@/components/ui-kit';
import { Button } from '@/components/ui/button';
import { useApi } from '@/lib/api';
import type { Guardian, SchoolClass } from '@/lib/types';

export default function GuardianMessages() {
  const { me, school } = useSession();
  const admin = me.membership?.role === 'SCHOOL_ADMIN';
  const staff = admin || me.membership?.role === 'TEACHER';
  // The queue written by gate taps is for administrators; teachers only send by hand.
  const [tab, setTab] = useState<'manual' | 'auto'>('manual');
  const automatic = admin && tab === 'auto';
  const classes = useApi<SchoolClass[]>(staff ? '/classes' : null);
  const [classChoice, setClass] = useState('');
  const [studentChoice, setStudent] = useState('');
  const [message, setMessage] = useState(`Yth. Bapak/Ibu wali siswa, kami dari ${school?.name ?? 'sekolah'}.`);
  const classId = classChoice || classes.data?.[0]?.id || '';
  const detail = useApi<SchoolClass & { students: { id: string; fullName: string; studentNumber: string }[] }>(classId ? `/classes/${classId}` : null);
  const students = detail.data?.students ?? [];
  const studentId = students.some((item) => item.id === studentChoice) ? studentChoice : (students[0]?.id ?? '');
  const guardians = useApi<Guardian[]>(studentId ? `/students/${studentId}/guardians` : null);
  if (!staff) return <Status error="Anda tidak memiliki akses ke halaman ini." />;

  return (
    <>
      <PageTitle
        title="WhatsApp Wali"
        description={
          automatic
            ? 'Pesan untuk wali saat siswa tiba, terlambat dan pulang lewat gerbang.'
            : 'Tombol membuka WhatsApp dengan nomor wali dan pesan di bawah; Anda yang memeriksa dan mengirimnya.'
        }
      />
      {admin && (
        <div role="group" aria-label="Jenis pesan" className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant={automatic ? 'outline' : 'default'} aria-pressed={!automatic} onClick={() => setTab('manual')}>
            Kirim manual
          </Button>
          <Button type="button" size="sm" variant={automatic ? 'default' : 'outline'} aria-pressed={automatic} onClick={() => setTab('auto')}>
            Otomatis dari gerbang
          </Button>
        </div>
      )}
      {automatic ? (
        <GuardianQueue />
      ) : (
        <>
          <Status loading={classes.loading} error={classes.error || detail.error} empty={classes.data?.length === 0 ? 'Belum ada kelas. Guru dapat menghubungi wali kelas perwaliannya.' : undefined} />
          <div className="grid gap-3 sm:max-w-2xl sm:grid-cols-2">
            <Select label="Kelas" value={classId} onChange={(event) => setClass(event.target.value)}>
              {classes.data?.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.academicYear.name})</option>)}
            </Select>
            <Select label="Siswa" value={studentId} onChange={(event) => setStudent(event.target.value)}>
              {students.map((item) => <option key={item.id} value={item.id}>{item.fullName} ({item.studentNumber})</option>)}
            </Select>
            <TextArea label="Pesan" rows={4} maxLength={1000} value={message} onChange={(event) => setMessage(event.target.value)} />
          </div>
          {studentId && (
            <Panel title="Orang tua / wali">
              <GuardianContacts guardians={guardians} message={message} />
            </Panel>
          )}
        </>
      )}
    </>
  );
}
