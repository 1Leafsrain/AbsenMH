'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useSession } from '@/components/app-shell';
import { StudentImport } from '@/components/student-import';
import { Field, Form, PageTitle, Panel, Status } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, useApi } from '@/lib/api';
import { type Student, statusLabel } from '@/lib/types';

export default function Students() {
  const admin = useSession().me.membership?.role === 'SCHOOL_ADMIN';
  const [search, setSearch] = useState('');
  const [cursors, setCursors] = useState<string[]>([]);
  const [added, setAdded] = useState('');
  const params = new URLSearchParams();
  if (search) params.set('q', search);
  if (cursors.length) params.set('cursor', cursors[cursors.length - 1]);
  const { data, nextCursor, loading, error, reload } = useApi<Student[]>(`/students?${params}`);

  return (
    <>
      <PageTitle title="Siswa" description={admin ? 'Seluruh siswa sekolah ini.' : 'Siswa di kelas perwalian Anda.'} />
      <Input
        type="search"
        aria-label="Cari nama atau NIS"
        placeholder="Cari nama atau NIS"
        className="bg-card"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          setCursors([]);
        }}
      />
      <Status loading={loading} error={error} empty={data?.length === 0 ? 'Tidak ada siswa.' : undefined} />
      {!!data?.length && (
        <div className="rounded-2xl border bg-card p-2 shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>NIS</TableHead>
                <TableHead>Nama</TableHead>
                <TableHead>Kelas</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((student) => (
                <TableRow key={student.id}>
                  <TableCell>{student.studentNumber}</TableCell>
                  <TableCell>
                    <Link className="font-medium text-primary hover:underline" href={`/siswa/${student.id}`}>{student.fullName}</Link>
                  </TableCell>
                  <TableCell>{student.currentClass?.name ?? '-'}</TableCell>
                  <TableCell><Badge variant="secondary">{statusLabel[student.status]}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <div className="flex gap-2">
        <Button variant="outline" disabled={!cursors.length} onClick={() => setCursors(cursors.slice(0, -1))}>Sebelumnya</Button>
        <Button variant="outline" disabled={!nextCursor} onClick={() => nextCursor && setCursors([...cursors, nextCursor])}>Berikutnya</Button>
      </div>
      {admin && (
        <Panel title="Tambah siswa">
          <Form
            submit="Simpan siswa"
            onSubmit={async (values) => {
              setAdded('');
              const { data: student } = await api<{ fullName: string; cardNumber: string | null }>('/students', { method: 'POST', body: values });
              setAdded(student.cardNumber ? `${student.fullName} ditambahkan dengan nomor kartu ${student.cardNumber}.` : `${student.fullName} ditambahkan.`);
              reload();
            }}
          >
            <Field label="NIS" name="studentNumber" required maxLength={30} />
            <Field label="Nama lengkap" name="fullName" required maxLength={150} />
            <Field label="Tanggal lahir (opsional)" name="birthDate" type="date" />
          </Form>
          <p className="mt-3 text-xs text-muted-foreground">Nomor kartu RFID dibuat otomatis untuk siswa baru.</p>
          {added && <p role="status" className="mt-2 text-sm font-semibold text-green-700">{added}</p>}
        </Panel>
      )}
      {admin && <StudentImport onImported={reload} />}
    </>
  );
}
